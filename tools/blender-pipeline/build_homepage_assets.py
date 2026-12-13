#!/usr/bin/env python3
"""
Headless Blender 4.5 LTS Asset Pipeline for Homepage Night Drive Overhaul (bevelez-ai).

Sculpts and exports 7 cinematic, instancing-friendly roadside hero `.glb` assets:
  1. la_palm_tree.glb           (~3K-5K tris)   California Fan Palm (Washingtonia robusta)
  2. la_viaduct_bay.glb         (~6K-10K tris)  LA Sixth Street Viaduct 16m seamless bay
  3. la_highway_gantry.glb      (~4K-6K tris)   LA Caltrans overhead freeway sign gantry
  4. mojave_joshua_tree.glb     (~3.5K-6K tris) Twisted Mojave Joshua Tree (Yucca brevifolia)
  5. mojave_boulder_cluster.glb (~3K-5K tris)   Stratified Mojave sandstone rock outcrop
  6. wind_turbine_modern.glb    (~4K-6K tris)   Modern utility wind turbine w/ RotorHub child
  7. outrun_highway_lamp.glb    (~2K-3K tris)   Retro-futuristic curved lamp + barrier module

Also renders a 1800x1000 Cycles studio contact sheet for mandatory visual verification.

Run headless:
  /Users/brandonvelez/Applications/Blender.app/Contents/MacOS/Blender \
      --background --python tools/blender-pipeline/build_homepage_assets.py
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
OUT_MODELS_DIR = os.path.join(REPO_ROOT, "assets", "night-drive-v2", "models")
SHEET_PATH = (
    "/Users/brandonvelez/.gemini/antigravity/brain/"
    "daf184d4-7358-487f-a84f-b5ac49e6d1dd/screenshots_blender/homepage_sheet_1.png"
)

os.makedirs(OUT_MODELS_DIR, exist_ok=True)
os.makedirs(os.path.dirname(SHEET_PATH), exist_ok=True)

# Coordinate mapping reminder (Blender Z-up -> glTF Y-up with export_yup=True):
#   Blender +X  -> glTF +X
#   Blender +Y  -> glTF -Z
#   Blender -Y  -> glTF +Z  (facing approaching driver / camera!)
#   Blender +Z  -> glTF +Y  (vertical height, base pivot at Z=0 -> Y=0!)


# ==============================================================================
# SCENE / MATERIAL / MESH UTILITIES (Blender 4.5 LTS Safe)
# ==============================================================================
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    # Remove any lingering data blocks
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
    roughness=0.65,
    specular=0.45,
    emission_color=None,
    emission_strength=0.0,
    double_sided=False,
    coat_weight=0.0,
    coat_roughness=0.2,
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
    if emission_color is not None and emission_strength > 0.0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission_color
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def ensure_material_index(obj, mat):
    for i, slot in enumerate(obj.data.materials):
        if slot == mat:
            return i
    obj.data.materials.append(mat)
    return len(obj.data.materials) - 1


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
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    mod = obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    mod.keep_sharp = keep_sharp
    mod.weight = weight
    mod.mode = "FACE_AREA"
    bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.select_set(False)


def apply_all_modifiers(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    for mod in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.select_set(False)


def smart_uv_object(obj, angle_limit_deg=66.0, island_margin=0.015):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    if not obj.data.uv_layers:
        obj.data.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(
        angle_limit=math.radians(angle_limit_deg),
        island_margin=island_margin,
        correct_aspect=True,
        scale_to_bounds=True,
    )
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)


def box_uv_bmesh(bm, scale=0.25, only_missing=False):
    """Fast deterministic triplanar box UV projection into [0,1] per face."""
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        if only_missing:
            has_uv = any(
                abs(l[uv_layer].uv.x) > 1e-6 or abs(l[uv_layer].uv.y) > 1e-6
                for l in f.loops
            )
            if has_uv:
                continue
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for l in f.loops:
            co = l.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * scale, co.y * scale
            elif ax >= ay:
                u, v = co.y * scale, co.z * scale
            else:
                u, v = co.x * scale, co.z * scale
            l[uv_layer].uv = (u % 1.0 if u < 0 else (u - math.floor(u)) if u > 1.0 else u,
                              v % 1.0 if v < 0 else (v - math.floor(v)) if v > 1.0 else v)


def box_uv_continuous_bmesh(bm, scale=0.25):
    """Triplanar box UV without modulo tearing across edges."""
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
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
        # Shift face island into [0,1] range cleanly while preserving continuity across face
        ou = math.floor(min(us))
        ov = math.floor(min(vs))
        for l, u, v in zip(f.loops, us, vs):
            l[uv_layer].uv = (u - ou, v - ov)


def count_tris_obj(obj):
    if obj.type != "MESH":
        return 0
    mesh = obj.data
    mesh.calc_loop_triangles()
    return len(mesh.loop_triangles)


def count_tris_objs(objs):
    return sum(count_tris_obj(o) for o in objs)


def add_loft_tube(
    bm,
    frames,
    profile_fn,
    mat_idx=0,
    cap_start=False,
    cap_end=False,
    closed_profile=True,
    smooth_ring=True,
    sharp_profile_indices=None,
    v_scale=1.0,
    u_scale=1.0,
):
    """
    Loft a custom 2D profile along a list of frames: (pos, right, up, t).
    profile_fn(t) returns list of (x_local, y_local) points.
    Creates clean continuous [0,1] UV mapping.
    """
    uv_layer = bm.loops.layers.uv.verify()
    rings = []
    n_stations = len(frames)
    sharp_set = set(sharp_profile_indices or [])

    for si, (pos, right, up, t) in enumerate(frames):
        prof = profile_fn(t)
        ring = []
        for px, py in prof:
            co = pos + right * px + up * py
            ring.append(bm.verts.new(co))
        rings.append(ring)

    n_prof = len(rings[0])
    n_seg = n_prof if closed_profile else (n_prof - 1)

    for si in range(n_stations - 1):
        r0 = rings[si]
        r1 = rings[si + 1]
        v0 = (si / max(1, n_stations - 1)) * v_scale
        v1 = ((si + 1) / max(1, n_stations - 1)) * v_scale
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

    if sharp_set:
        for si in range(n_stations - 1):
            for pi in sharp_set:
                if pi < n_prof:
                    e = bm.edges.get((rings[si][pi], rings[si + 1][pi]))
                    if e:
                        e.smooth = False

    if cap_start and closed_profile and len(rings[0]) >= 3:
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

    if cap_end and closed_profile and len(rings[-1]) >= 3:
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


def compute_parallel_transport_frames(points, initial_up=None):
    """Compute twist-free parallel transport frames (pos, right, up, t) along 3D polyline."""
    n = len(points)
    assert n >= 2
    tangents = []
    for i in range(n):
        if i == 0:
            t = (points[1] - points[0]).normalized()
        elif i == n - 1:
            t = (points[-1] - points[-2]).normalized()
        else:
            t = (points[i + 1] - points[i - 1]).normalized()
        tangents.append(t)

    if initial_up is None:
        ref = Vector((0, 0, 1)) if abs(tangents[0].z) < 0.92 else Vector((1, 0, 0))
        right = tangents[0].cross(ref).normalized()
        up = right.cross(tangents[0]).normalized()
    else:
        up = (initial_up - tangents[0] * initial_up.dot(tangents[0])).normalized()
        right = tangents[0].cross(up).normalized()

    frames = [(points[0], right, up, 0.0)]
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
        frames.append((points[i], right, up, i / (n - 1)))
    return frames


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

    add_loft_tube(
        bm,
        frames,
        prof,
        mat_idx=mat_idx,
        cap_start=cap_start,
        cap_end=cap_end,
        smooth_ring=True,
    )


def add_beveled_box(bm, center, size, bevel_w=0.02, bevel_segs=1, mat_idx=0, rot_euler=(0, 0, 0)):
    """Add a clean chamfered/beveled box with continuous UVs."""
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
        max_b = min(sx, sy, sz) * 0.35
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

    uv_layer = bm.loops.layers.uv.verify()
    for f in all_f:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        us, vs = [], []
        for l in f.loops:
            co = l.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * 0.35, co.y * 0.35
            elif ax >= ay:
                u, v = co.y * 0.35, co.z * 0.35
            else:
                u, v = co.x * 0.35, co.z * 0.35
            us.append(u)
            vs.append(v)
        ou, ov = math.floor(min(us)), math.floor(min(vs))
        for l, u, v in zip(f.loops, us, vs):
            l[uv_layer].uv = (u - ou, v - ov)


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
    """Parse binary glTF 2.0 header + JSON chunk to verify exact Y-up bounds, nodes, materials, tris."""
    with open(filepath, "rb") as f:
        magic, version, length = struct.unpack("<4sII", f.read(12))
        assert magic == b"glTF" and version == 2
        chunk_len, chunk_type = struct.unpack("<I4s", f.read(8))
        assert chunk_type == b"JSON"
        gltf = json.loads(f.read(chunk_len).decode("utf-8"))

    # Compute world bounds across nodes & meshes
    nodes = gltf.get("nodes", [])
    meshes = gltf.get("meshes", [])
    accessors = gltf.get("accessors", [])
    materials = [m["name"] for m in gltf.get("materials", [])]

    # Build parent lookup to resolve transforms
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
            q = nd.get("rotation", [0, 0, 0, 1])  # xyzw in glTF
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
            # Transform 8 AABB corners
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
# ASSET 1: LA CALIFORNIA FAN PALM (Washingtonia robusta) - la_palm_tree.glb
# ==============================================================================
def build_la_palm_tree():
    """
    Authentic tall California Fan Palm (~15.2m tall, ~3.8K-4.5K tris):
      - Gently leaning curved ringed trunk with crisp Washingtonia leaf-scar rings
      - Shaggy fibrous dry frond petiole skirt hugging upper 1.9m under the crown
      - 36 long, slender, gracefully weeping arched multi-segment palm fronds w/ clean [0,1] UVs
    Materials: palm_trunk, palm_skirt, palm_fronds
    """
    rng = random.Random(310808)
    mat_trunk = get_or_create_material(
        "palm_trunk",
        base_color=(0.27, 0.21, 0.16, 1.0),
        roughness=0.88,
        specular=0.22,
    )
    mat_skirt = get_or_create_material(
        "palm_skirt",
        base_color=(0.34, 0.23, 0.12, 1.0),
        roughness=0.92,
        specular=0.18,
        double_sided=True,
    )
    mat_fronds = get_or_create_material(
        "palm_fronds",
        base_color=(0.13, 0.27, 0.10, 1.0),
        roughness=0.60,
        specular=0.35,
        double_sided=True,
    )

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()

    # 1. Gently leaning organic S-curve trunk spine (0.0m -> 13.70m)
    trunk_h = 13.70
    n_rings = 56
    rad_segs = 14
    spine_pts = []
    for i in range(n_rings):
        t = i / (n_rings - 1)
        z = t * trunk_h
        # Graceful natural Sunset Blvd lean + subtle counter-curve near crown
        lean_x = 0.92 * math.sin(t * math.pi * 0.60) + 0.16 * (t ** 2)
        lean_y = -0.28 * math.sin(t * math.pi * 0.85) + 0.08 * math.sin(t * math.pi * 1.8)
        spine_pts.append(Vector((lean_x, lean_y, z)))

    frames = compute_parallel_transport_frames(spine_pts, initial_up=Vector((1, 0, 0)))

    def trunk_profile(t):
        # Root flare at bottom -> slender Washingtonia middle -> crown collar swell
        base_r = 0.205 * (1.0 - 0.19 * t) + 0.175 * math.exp(-t * 14.0)
        if t > 0.80:
            base_r += 0.042 * ((t - 0.80) / 0.20) ** 1.35
        # Crisp stepped horizontal Washingtonia leaf-scar annular rings
        phase = (t * 27.0) % 1.0
        ring_step = 0.095 * (1.0 - phase) if phase < 0.35 else -0.045 * math.sin((phase - 0.35) / 0.65 * math.pi)
        ring_mod = 1.0 + ring_step
        pts = []
        for k in range(rad_segs):
            ang = 2.0 * math.pi * k / rad_segs
            flute = 1.0 + 0.025 * math.sin(ang * 5.0 + t * 13.0)
            r = base_r * ring_mod * flute
            pts.append((r * math.cos(ang), r * math.sin(ang)))
        return pts

    add_loft_tube(
        bm,
        frames,
        trunk_profile,
        mat_idx=0,
        cap_start=True,
        cap_end=True,
        smooth_ring=True,
        v_scale=1.0,
    )

    crown_pos = spine_pts[-1]

    # 2. Iconic Shaggy Fibrous Dry Petiole Skirt (z = 11.45m .. 13.55m, ~2.1m tall!)
    # 2a. 4 overlapping flared shaggy petiole shingle collars hugging the upper trunk
    skirt_tiers = [
        (0.82, 0.88, 0.25, 0.40, 0.065),
        (0.86, 0.92, 0.27, 0.44, 0.075),
        (0.90, 0.96, 0.28, 0.46, 0.080),
        (0.94, 0.99, 0.26, 0.42, 0.070),
    ]
    for ti, (t_bot, t_top, r_top, r_bot, jag) in enumerate(skirt_tiers):
        idx_bot = int(t_bot * (n_rings - 1))
        idx_top = int(t_top * (n_rings - 1))
        p_bot = spine_pts[idx_bot]
        p_mid = (spine_pts[idx_bot] + spine_pts[idx_top]) * 0.5
        p_top = spine_pts[idx_top]
        s_frames = compute_parallel_transport_frames([p_top, p_mid, p_bot], initial_up=Vector((1, 0, 0)))
        s_segs = 16

        def skirt_prof(u, rb=r_bot, rt=r_top, j=jag, seed_off=ti * 1.7):
            r_base = rt * (1.0 - u) + rb * (u ** 0.82)
            pts = []
            for k in range(s_segs):
                ang = 2.0 * math.pi * k / s_segs
                ridge = (0.5 + 0.5 * math.sin(ang * 8.0 + seed_off)) * j * u
                pts.append(((r_base + ridge) * math.cos(ang), (r_base + ridge) * math.sin(ang)))
            return pts

        add_loft_tube(bm, s_frames, skirt_prof, mat_idx=1, cap_start=False, cap_end=False, smooth_ring=True)

    # 2b. 18 drooping dried petiole fronds hanging steeply down around the shaggy skirt
    n_dry = 18
    for di in range(n_dry):
        az = (di / n_dry) * 2.0 * math.pi + rng.uniform(-0.14, 0.14)
        z_off = rng.uniform(-0.95, -0.10)
        attach = crown_pos + Vector((math.cos(az) * 0.24, math.sin(az) * 0.24, z_off))
        out_dir = Vector((math.cos(az), math.sin(az), 0.0))
        side_dir = Vector((-math.sin(az), math.cos(az), 0.0))
        d_len = rng.uniform(1.15, 1.85)
        w_max = rng.uniform(0.16, 0.24)

        n_seg_d = 4
        rows = []
        for s in range(n_seg_d + 1):
            v = s / n_seg_d
            r_out = 0.14 + 0.44 * math.sin(v * math.pi * 0.62)
            dz = -d_len * (v ** 1.15)
            center = attach + out_dir * r_out + Vector((0, 0, dz))
            hw = w_max * (0.35 + 0.65 * math.sin(v * math.pi * 0.78)) * (1.0 - 0.62 * (v ** 2.0))
            vL = bm.verts.new(center - side_dir * hw - out_dir * 0.03)
            vC = bm.verts.new(center + out_dir * 0.025)
            vR = bm.verts.new(center + side_dir * hw - out_dir * 0.03)
            rows.append((vL, vC, vR, v))

        for s in range(n_seg_d):
            a0, b0, c0, v0 = rows[s]
            a1, b1, c1, v1 = rows[s + 1]
            for quad, u_pair in (((a0, b0, b1, a1), (0.0, 0.5)), ((b0, c0, c1, b1), (0.5, 1.0))):
                f = bm.faces.new(quad)
                f.material_index = 1
                f.smooth = True
                f.loops[0][uv_layer].uv = (u_pair[0], v0)
                f.loops[1][uv_layer].uv = (u_pair[1], v0)
                f.loops[2][uv_layer].uv = (u_pair[1], v1)
                f.loops[3][uv_layer].uv = (u_pair[0], v1)

    # 3. 36 Long, Slender, Gracefully Weeping Arched Sunset Blvd Palm Fronds (palm_fronds)
    #    Clean [0,1]x[0,1] UVs per frond for alpha-cutout palm_frond_atlas.webp!
    frond_tiers = [
        # (count, elev_min_deg, elev_max_deg, droop_min, droop_max, len_min, len_max, w_min, w_max, z_off)
        (6,   52.0,  72.0, 1.25, 1.65, 2.65, 3.15, 0.56, 0.68,  0.18),
        (10,  28.0,  46.0, 1.85, 2.35, 3.25, 3.85, 0.64, 0.78,  0.06),
        (12,   4.0,  22.0, 2.30, 2.85, 3.45, 4.10, 0.66, 0.80, -0.06),
        (8,  -18.0,  -2.0, 2.35, 2.95, 2.85, 3.40, 0.60, 0.72, -0.20),
    ]

    golden_angle = math.radians(137.507764)
    frond_idx = 0
    n_len_segs = 11  # 11 length x 2 width = 44 tris/frond -> 36 * 44 = 1,584 tris!

    for count, el0, el1, dr0, dr1, l0, l1, w0, w1, z_base in frond_tiers:
        for k in range(count):
            az = frond_idx * golden_angle + rng.uniform(-0.11, 0.11)
            frond_idx += 1
            elev = math.radians(rng.uniform(el0, el1))
            droop = rng.uniform(dr0, dr1)
            f_len = rng.uniform(l0, l1)
            f_w = rng.uniform(w0, w1)
            roll_twist = rng.uniform(-0.24, 0.24)
            wind_bend = rng.uniform(-0.22, 0.22)

            radial = Vector((math.cos(az), math.sin(az), 0.0))
            tangent_side = Vector((-math.sin(az), math.cos(az), 0.0))
            start_pos = crown_pos + radial * 0.12 + Vector((0, 0, z_base + rng.uniform(-0.04, 0.04)))

            # Graceful sweeping Sunset Blvd parabolic fountain-arc spine
            spine = []
            for s in range(n_len_segs + 1):
                v = s / n_len_segs
                horiz = math.cos(elev) * f_len * (v - 0.12 * (v ** 2.6))
                vert = math.sin(elev) * f_len * v - droop * (v ** 2.10)
                sway = wind_bend * (v ** 2.0)
                pt = start_pos + radial * horiz + Vector((0, 0, vert)) + tangent_side * sway
                spine.append(pt)

            rows = []
            for s in range(n_len_segs + 1):
                v = s / n_len_segs
                if s == 0:
                    f_tan = (spine[1] - spine[0]).normalized()
                elif s == n_len_segs:
                    f_tan = (spine[-1] - spine[-2]).normalized()
                else:
                    f_tan = (spine[s + 1] - spine[s - 1]).normalized()

                f_right = f_tan.cross(Vector((0, 0, 1)))
                if f_right.length < 1e-4:
                    f_right = tangent_side
                else:
                    f_right.normalize()
                f_up = f_right.cross(f_tan).normalized()
                ang_r = roll_twist * v
                cr, sr = math.cos(ang_r), math.sin(ang_r)
                f_right_r = f_right * cr + f_up * sr
                f_up_r = -f_right * sr + f_up * cr

                # Slender authentic petiole stem -> graceful tapered feathery frond ribbon -> fine drooping tip
                if v < 0.22:
                    w_env = 0.07 + 0.12 * ((v / 0.22) ** 1.5)
                else:
                    u_blade = (v - 0.22) / 0.78
                    w_env = 0.19 + 0.81 * (math.sin(u_blade * math.pi * 0.92) ** 0.78)
                    if u_blade > 0.65:
                        tip_t = (u_blade - 0.65) / 0.35
                        w_env *= (1.0 - 0.94 * (tip_t ** 1.25))
                hw = 0.5 * f_w * max(0.024, w_env)

                # Sculpted 3D V-arch leaflet camber (weeping leaflet edges + crisp raised midrib!)
                arch_drop = hw * (0.34 + 0.32 * v)
                midrib_lift = hw * 0.09
                pC = spine[s] + f_up_r * midrib_lift
                pL = spine[s] - f_right_r * hw - f_up_r * arch_drop
                pR = spine[s] + f_right_r * hw - f_up_r * arch_drop
                rows.append((bm.verts.new(pL), bm.verts.new(pC), bm.verts.new(pR), v))

            for s in range(n_len_segs):
                a0, b0, c0, v0 = rows[s]
                a1, b1, c1, v1 = rows[s + 1]
                for quad, (u0, u1) in (((a0, b0, b1, a1), (0.0, 0.5)), ((b0, c0, c1, b1), (0.5, 1.0))):
                    f = bm.faces.new(quad)
                    f.material_index = 2
                    f.smooth = True
                    f.loops[0][uv_layer].uv = (u0, v0)
                    f.loops[1][uv_layer].uv = (u1, v0)
                    f.loops[2][uv_layer].uv = (u1, v1)
                    f.loops[3][uv_layer].uv = (u0, v1)

    min_z = min(v.co.z for v in bm.verts)
    for v in bm.verts:
        v.co.z -= min_z

    obj = create_mesh_object("LAPalmTree", bm, [mat_trunk, mat_skirt, mat_fronds])
    return [obj]


# ==============================================================================
# ASSET 2: LA SIXTH STREET VIADUCT BAY (16m seamless Z-tile) - la_viaduct_bay.glb
# ==============================================================================
def build_la_viaduct_bay():
    """
    Authentic 16m seamless Z-tiling Los Angeles Sixth Street Viaduct ("Ribbon of Light"):
      - Z in [-8.0, +8.0] (Blender Y in [-8.0, +8.0])
      - Roadway clearance X in [-9.2, +9.2], Y_gltf in [0, 7.8] 100% UNOBSTRUCTED!
      - Sculpted beveled F-shape concrete Jersey barriers & expansion-joint pilasters at X = +-9.4
      - Smooth beveled canted parabolic twin concrete arch ribs rising cleanly to Y = 9.5m
      - Stainless hanger cables, forged steel tie-knuckles, recessed warm uplight channels
      - Detailed twin-arm LA cobra-head highway streetlamps at X = +-9.6, head at Y = 9.4m
    Materials: viaduct_concrete, viaduct_steel, viaduct_uplight, lamp_pole, lamp_glow
    """
    mat_conc = get_or_create_material(
        "viaduct_concrete",
        base_color=(0.56, 0.54, 0.52, 1.0),
        roughness=0.84,
        specular=0.30,
    )
    mat_steel = get_or_create_material(
        "viaduct_steel",
        base_color=(0.58, 0.60, 0.64, 1.0),
        metallic=0.86,
        roughness=0.34,
    )
    mat_uplight = get_or_create_material(
        "viaduct_uplight",
        base_color=(1.0, 0.72, 0.38, 1.0),
        roughness=0.18,
        emission_color=(1.0, 0.58, 0.24, 1.0),
        emission_strength=6.5,
    )
    mat_lamp_pole = get_or_create_material(
        "lamp_pole",
        base_color=(0.36, 0.39, 0.43, 1.0),
        metallic=0.78,
        roughness=0.38,
    )
    mat_lamp_glow = get_or_create_material(
        "lamp_glow",
        base_color=(1.0, 0.88, 0.64, 1.0),
        roughness=0.12,
        emission_color=(1.0, 0.80, 0.45, 1.0),
        emission_strength=9.0,
    )

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()

    # Remember: Blender Y = -Z_gltf, Blender Z = +Y_gltf, Blender X = +X_gltf.
    # For seamless 16m Z-tile, Blender Y spans exact [-8.0, +8.0]!

    for side in (-1, 1):
        # ------------------------------------------------------------------
        # 1. Sculpted Beveled Concrete F-Shape Jersey Barrier + Outer Deck Coping
        #    Road-facing inner toe strictly at |X| = 9.24m (clears [-9.2, +9.2]!)
        # ------------------------------------------------------------------
        # 2D profile in (|x|, z_height) order going CCW for side=+1 (reversed for side=-1)
        f_shape_pts = [
            (9.24, 0.00),   # road toe bottom
            (9.24, 0.10),   # curb lip
            (9.40, 0.35),   # 55-deg F-shape lower batter knee
            (9.46, 1.08),   # upper sloped wall
            (9.52, 1.18),   # inner top bevel
            (9.86, 1.18),   # parapet flat cap
            (9.94, 1.10),   # outer top bevel
            (9.96, 0.46),   # outer walkway ledge step
            (10.68, 0.46),  # outer architectural cantilevered coping deck
            (10.76, 0.38),  # fascia chamfer
            (10.76, 0.00),  # outer deck soffit bottom
        ]
        y_stations = [-8.0, -6.0, -4.0, -2.0, 0.0, 2.0, 4.0, 6.0, 8.0]
        frames_j = [
            (Vector((0.0, y, 0.0)), Vector((side * 1.0, 0.0, 0.0)), Vector((0.0, 0.0, 1.0)), (y + 8.0) / 16.0)
            for y in y_stations
        ]

        def jersey_prof(_t):
            # When side == -1, right=(-1,0,0), up=(0,0,1), forward=+Y => handedness flips;
            # reverse winding order when side == -1 so outward normals always point out!
            return f_shape_pts if side > 0 else list(reversed(f_shape_pts))

        add_loft_tube(
            bm,
            frames_j,
            jersey_prof,
            mat_idx=0,
            cap_start=False,
            cap_end=False,
            smooth_ring=False,
            v_scale=4.0,
        )

        # Expansion-joint concrete pilasters + arch springer haunch piers at bay seams (Y = +-8.0)
        # Half-piers at Y=-7.55 and Y=+7.55 seamlessly join adjacent 16m bays into monumental piers!
        for end_y in (-7.55, 7.55):
            add_beveled_box(
                bm,
                center=(side * 10.12, end_y, 0.82),
                size=(1.32, 0.90, 1.64),
                bevel_w=0.06,
                bevel_segs=1,
                mat_idx=0,
            )
            # Subtle architectural parapet collar cap
            add_beveled_box(
                bm,
                center=(side * 9.62, end_y, 1.24),
                size=(0.64, 0.88, 0.16),
                bevel_w=0.03,
                bevel_segs=1,
                mat_idx=0,
            )

        # Rhythmic intermediate expansion-joint pilasters & scupper collars at Y = -4, 0, +4
        for py in (-4.0, 0.0, 4.0):
            add_beveled_box(
                bm,
                center=(side * 9.72, py, 0.62),
                size=(0.56, 0.24, 1.24),
                bevel_w=0.025,
                bevel_segs=1,
                mat_idx=0,
            )
            # Galvanized steel expansion joint cover plate
            add_beveled_box(
                bm,
                center=(side * 9.52, py, 0.65),
                size=(0.14, 0.06, 1.12),
                bevel_w=0.01,
                bevel_segs=1,
                mat_idx=1,
            )

        # ------------------------------------------------------------------
        # 2. Smooth Beveled Canted Parabolic Concrete Arch Rib (Y in [-8, +8], crest Z = 9.50m!)
        #    Signature Sixth Street Viaduct outward-canted "Ribbon of Light"!
        # ------------------------------------------------------------------
        n_arch = 26
        arch_pts = []
        arch_ts = []
        for i in range(n_arch):
            t = i / (n_arch - 1)
            y = -8.0 + 16.0 * t
            u = y / 8.0  # -1..+1
            parab = max(0.0, 1.0 - u * u)
            # Graceful Sixth Street parabolic rise from springer (1.28m) to crest center (9.18m + half_h 0.32m = 9.50m!)
            z_center = 1.28 + 7.90 * (parab ** 0.78)
            # Signature outward ~9-degree architectural cant as arch rises
            x_center = side * (10.12 + 1.38 * (parab ** 0.68))
            arch_pts.append(Vector((x_center, y, z_center)))
            arch_ts.append(t)

        arch_frames = []
        for i in range(n_arch):
            p = arch_pts[i]
            if i == 0:
                tang = (arch_pts[1] - arch_pts[0]).normalized()
            elif i == n_arch - 1:
                tang = (arch_pts[-1] - arch_pts[-2]).normalized()
            else:
                tang = (arch_pts[i + 1] - arch_pts[i - 1]).normalized()
            # Outward canted normal: tilted ~10 deg outward
            cant_x = Vector((side * 0.985, 0.0, -0.174)).normalized()
            up_v = cant_x.cross(tang).normalized()
            if up_v.z < 0:
                up_v = -up_v
            right_v = tang.cross(up_v).normalized()
            if right_v.x * side < 0:
                right_v = -right_v
            arch_frames.append((p, right_v, up_v, arch_ts[i]))

        # Chamfered hexagonal/trapezoidal concrete arch cross-section with recessed bottom-inner uplight cove!
        def arch_profile(t):
            u = abs(t * 2.0 - 1.0)  # 0 at crown, 1 at springers
            # Muscular haunch taper at piers -> sleek crown
            hw = 0.28 + 0.11 * (u ** 1.5)
            hh = 0.32 + 0.14 * (u ** 1.6)
            ch = 0.075
            # Cross-section in (right_outward, up) coordinates (8 beveled vertices + recessed cove notch on inner soffit)
            pts = [
                (-hw + ch, -hh),         # inner bottom chamfer
                (-hw * 0.22, -hh),       # cove outer lip
                (-hw * 0.22, -hh + 0.09),# cove ceiling inner
                (hw * 0.22, -hh + 0.09), # cove ceiling outer
                (hw * 0.22, -hh),        # cove lip
                (hw - ch, -hh),          # outer bottom chamfer
                (hw, -hh + ch),          # outer lower side
                (hw * 0.92, hh - ch),    # outer upper side
                (hw * 0.92 - ch, hh),    # outer top chamfer
                (-hw * 0.92 + ch, hh),   # inner top chamfer
                (-hw * 0.92, hh - ch),   # inner upper side
                (-hw, -hh + ch),         # inner lower side
            ]
            return pts if side > 0 else list(reversed(pts))

        add_loft_tube(
            bm,
            arch_frames,
            arch_profile,
            mat_idx=0,
            cap_start=False,
            cap_end=False,
            smooth_ring=True,
            v_scale=6.0,
        )

        # Ensure exact seamless Z in [-8.0, +8.0] (Blender Y in [-8.0, +8.0]) clamping on arch springer ends!
        for v in bm.verts:
            if v.co.y < -8.0:
                v.co.y = -8.0
            elif v.co.y > 8.0:
                v.co.y = 8.0

        # ------------------------------------------------------------------
        # 3. Recessed Warm Architectural Uplight Channels (viaduct_uplight)
        #    Continuous glowing LED ribbon inside the soffit cove along the entire arch!
        # ------------------------------------------------------------------
        uplight_frames = arch_frames[1:-1]

        def uplight_profile(t):
            u = abs(t * 2.0 - 1.0)
            hh = 0.32 + 0.14 * (u ** 1.6)
            w = 0.105
            y0 = -hh + 0.015
            y1 = -hh + 0.078
            pts = [(-w, y0), (w, y0), (w, y1), (-w, y1)]
            return pts if side > 0 else list(reversed(pts))

        add_loft_tube(
            bm,
            uplight_frames,
            uplight_profile,
            mat_idx=2,
            cap_start=True,
            cap_end=True,
            smooth_ring=False,
            v_scale=4.0,
        )

        # Architectural pier base grazing uplight lenses at arch springers
        for end_y in (-7.25, 7.25):
            add_beveled_box(
                bm,
                center=(side * 10.12, end_y, 1.66),
                size=(0.44, 0.24, 0.06),
                bevel_w=0.01,
                bevel_segs=1,
                mat_idx=2,
            )

        # ------------------------------------------------------------------
        # 4. Stainless Hanger Cables & Forged Steel Tie-Knuckles (viaduct_steel)
        #    7 angled suspender cables per side connecting canted arch to parapet deck
        # ------------------------------------------------------------------
        stay_ys = [-5.4, -3.6, -1.8, 0.0, 1.8, 3.6, 5.4]
        for sy in stay_ys:
            u = sy / 8.0
            parab = max(0.0, 1.0 - u * u)
            ax = side * (10.12 + 1.38 * (parab ** 0.68))
            az = 1.28 + 7.90 * (parab ** 0.78) - (0.30 + 0.11 * (abs(u) ** 1.6))
            # Lower deck anchorage cleanly on top of Jersey parapet outside road clearance
            dx = side * 9.68
            dz = 1.18
            dy = sy * 0.94  # Subtle fan splay toward mid-span

            p_bot = Vector((dx, dy, dz))
            p_top = Vector((ax, sy, az))
            cable_dir = (p_top - p_bot).normalized()

            # Taut stainless hanger cable (6-sided smooth)
            add_cylinder_strut(bm, p_bot + cable_dir * 0.42, p_top - cable_dir * 0.28, 0.032, 0.032, segs=6, mat_idx=1)

            # Lower forged steel swage socket + tapered clevis boot + tension hex nut
            add_cylinder_strut(bm, p_bot - cable_dir * 0.04, p_bot + cable_dir * 0.46, 0.088, 0.052, segs=8, mat_idx=1)
            add_beveled_box(
                bm,
                center=(dx, dy, dz + 0.03),
                size=(0.24, 0.26, 0.10),
                bevel_w=0.015,
                bevel_segs=1,
                mat_idx=1,
            )

            # Upper forged steel tie-knuckle clevis lug gripping arch soffit
            add_cylinder_strut(bm, p_top - cable_dir * 0.34, p_top + cable_dir * 0.08, 0.055, 0.082, segs=8, mat_idx=1)
            add_beveled_box(
                bm,
                center=(ax, sy, az + 0.04),
                size=(0.24, 0.24, 0.20),
                bevel_w=0.02,
                bevel_segs=1,
                mat_idx=1,
            )

        # ------------------------------------------------------------------
        # 5. Detailed Twin-Arm LA Cobra-Head Highway Streetlamp
        #    Positioned cleanly at X = +-9.60m, Y = +7.10m (pier node, clear of arch & cables!)
        #    Luminaire head cleanly at Z = 9.40m (glTF Y = 9.40m!)
        # ------------------------------------------------------------------
        pole_x = side * 9.60
        pole_y = 7.05
        # Bolted octagonal steel pedestal base flange on parapet (Z = 1.18..1.65m)
        add_cylinder_strut(bm, (pole_x, pole_y, 1.18), (pole_x, pole_y, 1.32), 0.23, 0.22, segs=8, mat_idx=3)
        add_cylinder_strut(bm, (pole_x, pole_y, 1.32), (pole_x, pole_y, 1.68), 0.18, 0.145, segs=10, mat_idx=3)
        # Tapered galvanized streetlamp shaft (Z = 1.68..8.52m)
        add_cylinder_strut(bm, (pole_x, pole_y, 1.68), (pole_x, pole_y, 8.55), 0.132, 0.078, segs=10, mat_idx=3)
        # Decorative cast mounting bracket collars + handhole cover
        add_cylinder_strut(bm, (pole_x, pole_y, 8.20), (pole_x, pole_y, 8.58), 0.11, 0.11, segs=10, mat_idx=3)
        add_cylinder_strut(bm, (pole_x, pole_y, 8.58), (pole_x, pole_y, 8.80), 0.075, 0.035, segs=8, mat_idx=3)

        # Twin curved galvanized gooseneck arms:
        # Arm A (main roadway arm): curves inward over highway to |X| = 7.42m, Z = 9.40m (strictly above Y=7.8!)
        # Arm B (outer walkway arm): curves outward over sidewalk to |X| = 11.15m, Z = 9.38m (arch at Y=7.05 is down at Z~3.6m!)
        arm_specs = [
            # (dir_mult, reach_x, end_z, head_len, head_w)
            (-side, 2.15, 9.40, 0.92, 0.36),  # Inward roadway cobra-head
            (+side, 1.48, 9.38, 0.72, 0.30),  # Outward sidewalk cobra-head
        ]
        for dir_x, reach, head_z, h_len, h_w in arm_specs:
            arm_pts = []
            n_arm = 11
            for ai in range(n_arm):
                u = ai / (n_arm - 1)
                ax = pole_x + dir_x * (reach * (u ** 0.88))
                # Graceful upward gooseneck arc peaking slightly above luminaire head
                az = 8.42 + (head_z - 8.42) * math.sin(u * math.pi * 0.62) + 0.18 * math.sin(u * math.pi)
                arm_pts.append(Vector((ax, pole_y, az)))

            a_frames = compute_parallel_transport_frames(arm_pts, initial_up=Vector((0, 0, 1)))

            def arm_prof(u):
                r = 0.056 * (1.0 - 0.34 * u)
                return [
                    (r * math.cos(2 * math.pi * k / 8), r * math.sin(2 * math.pi * k / 8))
                    for k in range(8)
                ]

            add_loft_tube(bm, a_frames, arm_prof, mat_idx=3, cap_start=True, cap_end=True, smooth_ring=True)

            # Angled gusset strut bracing bracket beneath gooseneck
            brace_p0 = Vector((pole_x, pole_y, 7.92))
            brace_p1 = arm_pts[4]
            add_cylinder_strut(bm, brace_p0, brace_p1, 0.024, 0.022, segs=6, mat_idx=3)

            # Sculpted Ribbed LA Cobra-Head Luminaire Housing at arm tip!
            tip = arm_pts[-1]
            hx = tip.x + dir_x * (h_len * 0.42)
            hz = tip.z + 0.03

            # Aerodynamic tapered multi-station cobra-head shell
            cobra_pts = [
                Vector((tip.x - dir_x * 0.06, pole_y, hz)),
                Vector((tip.x + dir_x * (h_len * 0.28), pole_y, hz + 0.045)),
                Vector((tip.x + dir_x * (h_len * 0.68), pole_y, hz + 0.035)),
                Vector((tip.x + dir_x * (h_len * 0.98), pole_y, hz - 0.015)),
            ]
            c_frames = compute_parallel_transport_frames(cobra_pts, initial_up=Vector((0, 0, 1)))

            def cobra_prof(u, hw=h_w):
                # Slip-fitter neck -> wide rounded cobra hood -> streamlined nose
                w_scale = 0.28 + 0.72 * math.sin(max(0.08, min(0.95, u)) * math.pi * 0.85)
                h_scale = 0.55 + 0.45 * math.sin(max(0.1, min(0.95, u)) * math.pi)
                rx = hw * 0.52 * w_scale
                rz = 0.095 * h_scale
                pts = []
                for k in range(10):
                    ang = 2.0 * math.pi * k / 10
                    # Flatten underside slightly for crisp lens bezel
                    z_v = rz * math.sin(ang)
                    if z_v < 0:
                        z_v *= 0.45
                    pts.append((rx * math.cos(ang), z_v))
                return pts

            add_loft_tube(bm, c_frames, cobra_prof, mat_idx=3, cap_start=True, cap_end=True, smooth_ring=True)

            # 3 Sculpted Dorsal Heat-Sink Cooling Ribs atop the cobra-head housing
            for ry in (-h_w * 0.22, 0.0, h_w * 0.22):
                add_beveled_box(
                    bm,
                    center=(hx, pole_y + ry, hz + 0.095),
                    size=(h_len * 0.56, 0.022, 0.038),
                    bevel_w=0.005,
                    bevel_segs=1,
                    mat_idx=3,
                )

            # Glowing Recessed Prismatic Cobra-Head Luminaire Diffuser Lens (lamp_glow)
            add_beveled_box(
                bm,
                center=(hx + dir_x * 0.08, pole_y, hz - 0.048),
                size=(h_len * 0.58, h_w * 0.66, 0.042),
                bevel_w=0.012,
                bevel_segs=1,
                mat_idx=4,
            )

    mark_sharp_by_angle(bm, angle_deg=44.0)
    obj = create_mesh_object(
        "LAViaductBay",
        bm,
        [mat_conc, mat_steel, mat_uplight, mat_lamp_pole, mat_lamp_glow],
    )
    apply_weighted_normals(obj, keep_sharp=True, weight=50)

    # STRICT AUTOMATED ROADWAY CLEARANCE ASSERTION: X in [-9.2, +9.2], Z_blender(Y_gltf) in [0, 7.8]
    for v in obj.data.vertices:
        if abs(v.co.x) < 9.19 and v.co.z < 7.79:
            raise RuntimeError(
                f"VIADUCT CLEARANCE VIOLATION: vertex at Blender({v.co.x:.3f}, {v.co.y:.3f}, {v.co.z:.3f}) "
                f"intrudes inside roadway clearance |X|<9.2, Y<7.8!"
            )
    return [obj]


# ==============================================================================
# ASSET 3: LA FREEWAY SIGN GANTRY - la_highway_gantry.glb
# ==============================================================================
def build_la_highway_gantry():
    """
    Authentic riveted/bolted steel truss overhead LA Freeway Sign Gantry:
      - Spans X = +-10.5m, bottom clearance Y >= 6.8m 100% UNOBSTRUCTED!
      - Cylindrical steel side towers with bolted flange baseplates & stiffener gussets
      - Cross-braced 3D Warren truss beam + catwalk maintenance grate w/ handrails
      - Overhead sign floodlight fixtures + framed freeway sign plates facing +Z (Blender -Y)
      - Clean [0,1] UVs on sign_plate_left and sign_plate_right for crisp canvas signage!
    Materials: gantry_steel, sign_plate_left, sign_plate_right, gantry_lamp
    """
    mat_steel = get_or_create_material(
        "gantry_steel",
        base_color=(0.34, 0.37, 0.40, 1.0),
        metallic=0.82,
        roughness=0.40,
    )
    mat_sign_l = get_or_create_material(
        "sign_plate_left",
        base_color=(0.05, 0.30, 0.18, 1.0),  # Caltrans Highway Green preview
        roughness=0.58,
        specular=0.40,
    )
    mat_sign_r = get_or_create_material(
        "sign_plate_right",
        base_color=(0.05, 0.30, 0.18, 1.0),
        roughness=0.58,
        specular=0.40,
    )
    mat_lamp = get_or_create_material(
        "gantry_lamp",
        base_color=(1.0, 0.94, 0.78, 1.0),
        roughness=0.14,
        emission_color=(1.0, 0.90, 0.65, 1.0),
        emission_strength=10.0,
    )

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()

    # 1. Twin Cylindrical Steel Side Towers at X = +-10.5m
    tower_x = 10.5
    leg_dy = 0.54  # Front/rear columns at Y = +-0.54
    for side in (-1, 1):
        tx = side * tower_x
        # Shared concrete/steel anchor plinth baseplate frame at Z = 0
        add_beveled_box(
            bm,
            center=(tx, 0.0, 0.06),
            size=(0.92, 1.88, 0.12),
            bevel_w=0.02,
            bevel_segs=1,
            mat_idx=0,
        )

        for y_off in (-leg_dy, leg_dy):
            # Bolted circular flange baseplate + 4 gusset ribs + 4 hex anchor bolts
            add_cylinder_strut(bm, (tx, y_off, 0.12), (tx, y_off, 0.20), 0.34, 0.34, segs=12, mat_idx=0)
            for bi in range(4):
                ang = (bi + 0.5) * math.pi * 0.5
                gx = tx + math.cos(ang) * 0.22
                gy = y_off + math.sin(ang) * 0.22
                add_beveled_box(
                    bm,
                    center=(gx, gy, 0.34),
                    size=(0.14, 0.035, 0.30),
                    bevel_w=0.0,
                    mat_idx=0,
                    rot_euler=(0, 0, ang),
                )
                bx = tx + math.cos(ang + 0.785) * 0.27
                by = y_off + math.sin(ang + 0.785) * 0.27
                add_cylinder_strut(bm, (bx, by, 0.18), (bx, by, 0.27), 0.032, 0.032, segs=6, mat_idx=0)

            # Main vertical cylindrical steel column (Z = 0.20 -> 8.80m)
            add_cylinder_strut(bm, (tx, y_off, 0.20), (tx, y_off, 8.80), 0.165, 0.145, segs=12, mat_idx=0)
            # Mid-height bolted flange splice collar
            add_cylinder_strut(bm, (tx, y_off, 4.35), (tx, y_off, 4.50), 0.22, 0.22, segs=12, mat_idx=0)
            # Top welded saddle cap
            add_cylinder_strut(bm, (tx, y_off, 8.78), (tx, y_off, 8.92), 0.18, 0.12, segs=10, mat_idx=0)

        # Diagonal tower X-bracing & horizontal struts between front/rear legs
        brace_zs = [1.4, 3.0, 4.6, 6.2, 7.35, 8.55]
        for i in range(len(brace_zs) - 1):
            z0, z1 = brace_zs[i], brace_zs[i + 1]
            add_cylinder_strut(bm, (tx, -leg_dy, z0), (tx, leg_dy, z0), 0.048, 0.048, segs=6, mat_idx=0)
            if i < len(brace_zs) - 2:
                add_cylinder_strut(bm, (tx, -leg_dy, z0), (tx, leg_dy, z1), 0.040, 0.040, segs=6, mat_idx=0)
                add_cylinder_strut(bm, (tx, leg_dy, z0), (tx, -leg_dy, z1), 0.040, 0.040, segs=6, mat_idx=0)
        add_cylinder_strut(bm, (tx, -leg_dy, 8.55), (tx, leg_dy, 8.55), 0.055, 0.055, segs=6, mat_idx=0)

    # Maintenance access ladder on left outer tower (-X side)
    lx_lad = -tower_x - 0.24
    for yr in (-0.22, 0.22):
        add_cylinder_strut(bm, (lx_lad, yr, 0.55), (lx_lad, yr, 7.85), 0.022, 0.022, segs=6, mat_idx=0)
    for rung_i in range(14):
        rz = 0.85 + rung_i * 0.50
        add_cylinder_strut(bm, (lx_lad, -0.22, rz), (lx_lad, 0.22, rz), 0.015, 0.015, segs=5, mat_idx=0)

    # 2. Cross-Braced 3D Box Warren Truss Beam (X in [-10.75, +10.75], Z in [7.35, 8.55])
    z_bot, z_top = 7.35, 8.55
    for cz in (z_bot, z_top):
        for cy in (-leg_dy, leg_dy):
            add_cylinder_strut(bm, (-10.80, cy, cz), (10.80, cy, cz), 0.095, 0.095, segs=10, mat_idx=0)

    # Warren truss diagonal webs (12 bays across 20.4m span = 1.7m per bay)
    n_bays = 12
    x_start, x_end = -10.2, 10.2
    dx_bay = (x_end - x_start) / n_bays
    for bi in range(n_bays):
        x0 = x_start + bi * dx_bay
        x1 = x0 + dx_bay
        up_diag = (bi % 2 == 0)
        for cy in (-leg_dy, leg_dy):
            if up_diag:
                add_cylinder_strut(bm, (x0, cy, z_bot), (x1, cy, z_top), 0.044, 0.044, segs=6, mat_idx=0)
            else:
                add_cylinder_strut(bm, (x0, cy, z_top), (x1, cy, z_bot), 0.044, 0.044, segs=6, mat_idx=0)
        for cz in (z_bot, z_top):
            add_cylinder_strut(bm, (x0, -leg_dy, cz), (x0, leg_dy, cz), 0.038, 0.038, segs=6, mat_idx=0)
        add_cylinder_strut(bm, (x0, -leg_dy, z_bot), (x1, leg_dy, z_bot), 0.028, 0.028, segs=5, mat_idx=0)
    for cz in (z_bot, z_top):
        add_cylinder_strut(bm, (x_end, -leg_dy, cz), (x_end, leg_dy, cz), 0.038, 0.038, segs=6, mat_idx=0)

    # 3. Catwalk Maintenance Grate + Handrail along rear (+Y_blender = -Z_gltf) at Z = 7.22m
    cw_y = 0.98
    cw_z = 7.22
    for sy in (cw_y - 0.34, cw_y + 0.34):
        add_beveled_box(bm, (0.0, sy, cw_z), (20.4, 0.06, 0.12), bevel_w=0.0, mat_idx=0)
    # Slatted maintenance grate crossbars (crisp non-beveled bars keep tri count lean & sharp!)
    for gi in range(22):
        gx = -9.95 + gi * (19.9 / 21.0)
        add_beveled_box(bm, (gx, cw_y, cw_z + 0.02), (0.08, 0.66, 0.04), bevel_w=0.0, mat_idx=0)
    for bx in (-9.0, -6.0, -3.0, 0.0, 3.0, 6.0, 9.0):
        add_cylinder_strut(bm, (bx, leg_dy, z_bot), (bx, cw_y + 0.32, cw_z), 0.032, 0.032, segs=6, mat_idx=0)
        add_cylinder_strut(bm, (bx, cw_y + 0.34, cw_z), (bx, cw_y + 0.34, cw_z + 1.08), 0.026, 0.026, segs=6, mat_idx=0)
    add_cylinder_strut(bm, (-9.2, cw_y + 0.34, cw_z + 1.06), (9.2, cw_y + 0.34, cw_z + 1.06), 0.024, 0.024, segs=6, mat_idx=0)
    add_cylinder_strut(bm, (-9.2, cw_y + 0.34, cw_z + 0.56), (9.2, cw_y + 0.34, cw_z + 0.56), 0.020, 0.020, segs=6, mat_idx=0)

    # 4. Crisp Framed Freeway Sign Plates + Overhead Sign Floodlight Fixtures
    sign_specs = [
        (-3.85, 6.20, 2.28, 1, 3),  # sign_plate_left  (2.72:1 aspect)
        (+3.95, 5.80, 2.18, 2, 3),  # sign_plate_right (2.66:1 aspect)
    ]
    sign_z_center = 8.08
    sign_y_back = -leg_dy - 0.08
    sign_y_face = sign_y_back - 0.14

    for cx, sw, sh, mat_idx, n_lights in sign_specs:
        add_beveled_box(
            bm,
            center=(cx, sign_y_back - 0.05, sign_z_center),
            size=(sw + 0.18, 0.12, sh + 0.18),
            bevel_w=0.025,
            bevel_segs=1,
            mat_idx=0,
        )
        fw = 0.09
        fd = 0.06
        add_beveled_box(bm, (cx, sign_y_face - 0.015, sign_z_center + sh * 0.5 + fw * 0.45), (sw + 2 * fw, fd, fw), 0.012, 1, 0)
        add_beveled_box(bm, (cx, sign_y_face - 0.015, sign_z_center - sh * 0.5 - fw * 0.45), (sw + 2 * fw, fd, fw), 0.012, 1, 0)
        add_beveled_box(bm, (cx - sw * 0.5 - fw * 0.45, sign_y_face - 0.015, sign_z_center), (fw, fd, sh + 0.02), 0.012, 1, 0)
        add_beveled_box(bm, (cx + sw * 0.5 + fw * 0.45, sign_y_face - 0.015, sign_z_center), (fw, fd, sh + 0.02), 0.012, 1, 0)

        for bx in (cx - sw * 0.34, cx, cx + sw * 0.34):
            add_beveled_box(bm, (bx, -leg_dy - 0.02, sign_z_center), (0.10, 0.16, sh * 0.88), 0.0, 1, 0)

        xL = cx - sw * 0.5
        xR = cx + sw * 0.5
        zB = sign_z_center - sh * 0.5
        zT = sign_z_center + sh * 0.5
        yp = sign_y_face - 0.004

        vBL = bm.verts.new((xL, yp, zB))
        vBR = bm.verts.new((xR, yp, zB))
        vTR = bm.verts.new((xR, yp, zT))
        vTL = bm.verts.new((xL, yp, zT))
        f_sign = bm.faces.new((vBL, vBR, vTR, vTL))
        f_sign.material_index = mat_idx
        f_sign.smooth = False
        f_sign.loops[0][uv_layer].uv = (0.0, 0.0)
        f_sign.loops[1][uv_layer].uv = (1.0, 0.0)
        f_sign.loops[2][uv_layer].uv = (1.0, 1.0)
        f_sign.loops[3][uv_layer].uv = (0.0, 1.0)

        # Overhead Sign Floodlight Fixtures arching forward from top frame rail!
        for li in range(n_lights):
            u = (li + 0.5) / n_lights
            lx = xL + sw * (0.14 + 0.72 * u)
            arm_p = [
                Vector((lx, sign_y_back, zT + 0.06)),
                Vector((lx, sign_y_face - 0.45, zT + 0.34)),
                Vector((lx, sign_y_face - 1.15, zT + 0.26)),
            ]
            af = compute_parallel_transport_frames(arm_p, initial_up=Vector((0, 0, 1)))
            add_loft_tube(
                bm,
                af,
                lambda _u: [(0.026 * math.cos(2 * math.pi * k / 6), 0.026 * math.sin(2 * math.pi * k / 6)) for k in range(6)],
                mat_idx=0,
                cap_start=True,
                cap_end=True,
                smooth_ring=True,
            )
            lp = arm_p[-1]
            add_beveled_box(
                bm,
                center=(lp.x, lp.y - 0.04, lp.z - 0.02),
                size=(0.42, 0.22, 0.12),
                bevel_w=0.012,
                bevel_segs=1,
                mat_idx=0,
                rot_euler=(math.radians(38.0), 0.0, 0.0),
            )
            add_beveled_box(
                bm,
                center=(lp.x, lp.y + 0.02, lp.z - 0.075),
                size=(0.34, 0.14, 0.045),
                bevel_w=0.0,
                mat_idx=3,
                rot_euler=(math.radians(38.0), 0.0, 0.0),
            )

    mark_sharp_by_angle(bm, angle_deg=44.0)
    obj = create_mesh_object("LAHighwayGantry", bm, [mat_steel, mat_sign_l, mat_sign_r, mat_lamp])
    apply_weighted_normals(obj, keep_sharp=True, weight=50)

    # STRICT AUTOMATED ROADWAY CLEARANCE ASSERTION: |X| < 9.6, Y_gltf < 6.80
    for v in obj.data.vertices:
        if abs(v.co.x) < 9.60 and v.co.z < 6.79:
            raise RuntimeError(
                f"GANTRY CLEARANCE VIOLATION: vertex at Blender({v.co.x:.3f}, {v.co.y:.3f}, {v.co.z:.3f}) "
                f"intrudes below Y=6.80m roadway clearance!"
            )
    return [obj]


# ==============================================================================
# ASSET 4A: MOJAVE JOSHUA TREE (Yucca brevifolia) - mojave_joshua_tree.glb
# ==============================================================================
def build_mojave_joshua_tree():
    """
    Real twisted Mojave Joshua Tree (Yucca brevifolia, ~6.4m tall, ~4.8K-5.6K tris):
      - Deeply furrowed gnarled fibrous bark trunk branching into crooked upward-curving arms
      - Thick shaggy reflexed dead-leaf skirts wrapping upper limb necks
      - Dense layered large UV-mapped spiky 3D keeled dagger rosette leaf clusters!
    Materials: joshua_bark, joshua_foliage
    """
    rng = random.Random(760366)
    mat_bark = get_or_create_material(
        "joshua_bark",
        base_color=(0.20, 0.15, 0.10, 1.0),
        roughness=0.94,
        specular=0.14,
    )
    mat_foliage = get_or_create_material(
        "joshua_foliage",
        base_color=(0.22, 0.33, 0.13, 1.0),
        roughness=0.68,
        specular=0.28,
        double_sided=True,
    )

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()

    def eval_catmull(pts, n_samples):
        out = []
        m = len(pts)
        ext = [pts[0] + (pts[0] - pts[1])] + list(pts) + [pts[-1] + (pts[-1] - pts[-2])]
        for si in range(n_samples):
            u = (si / (n_samples - 1)) * (m - 1)
            idx = min(m - 2, int(u))
            t = u - idx
            p0, p1, p2, p3 = ext[idx], ext[idx + 1], ext[idx + 2], ext[idx + 3]
            t2, t3 = t * t, t * t * t
            p = 0.5 * (
                (2.0 * p1)
                + (-p0 + p2) * t
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            out.append(p)
        return out

    def add_bark_limb(ctrl_pts, r_start, r_end, n_stations=16, segs=12, flare_base=False, phase=0.0):
        pts = eval_catmull(ctrl_pts, n_stations)
        # Subtle gnarly desert crookedness jitter along interior limb nodes
        for si in range(1, n_stations - 1):
            t = si / (n_stations - 1)
            pts[si] += Vector((
                0.042 * math.sin(t * 14.0 + phase),
                0.042 * math.cos(t * 11.0 + phase * 1.3),
                0.0,
            ))
        frames = compute_parallel_transport_frames(pts, initial_up=Vector((1, 0, 0)))

        def bark_prof(t):
            r = r_start * (1.0 - t) + r_end * t
            if flare_base:
                r += 0.13 * math.exp(-t * 8.5)
            # Organic gnarled fibrous horizontal bark knots + leaf-base bands
            ring_knob = 1.0 + 0.095 * math.sin(t * math.pi * 15.0 + phase) + 0.045 * math.cos(t * math.pi * 25.0)
            res = []
            for k in range(segs):
                ang = 2.0 * math.pi * k / segs
                # Deep organic fibrous bark flutes with smooth helical twist
                furrow = (
                    1.0
                    + 0.145 * math.sin(ang * 6.0 + t * 5.2 + phase)
                    + 0.075 * math.cos(ang * 3.0 - t * 3.8 + phase * 0.7)
                )
                rk = r * ring_knob * furrow
                res.append((rk * math.cos(ang), rk * math.sin(ang)))
            return res

        add_loft_tube(bm, frames, bark_prof, mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True)
        tip_pos = pts[-1]
        tip_dir = (pts[-1] - pts[-2]).normalized()
        return tip_pos, tip_dir

    def add_spiky_rosette(tip_pos, tip_dir, radius=0.66, n_blades=42, scale_h=1.15):
        """Build an explosive dense Mojave Yucca spiky dagger rosette + shaggy dried lower beard."""
        up = tip_dir.normalized()
        ref = Vector((1, 0, 0)) if abs(up.x) < 0.9 else Vector((0, 1, 0))
        right = up.cross(ref).normalized()
        fwd = right.cross(up).normalized()

        # Shaggy layered dried dead-leaf collar hugging the upper 0.55m of branch beneath green crown!
        for tier in (0, 1):
            n_sk = 12
            z_drop = (0.14 + tier * 0.24) * scale_h
            for di in range(n_sk):
                az = (di / n_sk) * 2.0 * math.pi + tier * 0.26 + rng.uniform(-0.14, 0.14)
                rad_d = right * math.cos(az) + fwd * math.sin(az)
                side_d = (-right * math.sin(az) + fwd * math.cos(az)).normalized()
                p0 = tip_pos - up * z_drop + rad_d * 0.095
                p1 = p0 + rad_d * (0.20 * scale_h) - up * (0.16 * scale_h)
                p2 = p0 + rad_d * (0.24 * scale_h) - up * (0.38 * scale_h)
                w0, w1 = 0.048 * scale_h, 0.024 * scale_h
                v0L, v0R = bm.verts.new(p0 - side_d * w0), bm.verts.new(p0 + side_d * w0)
                v1L, v1R = bm.verts.new(p1 - side_d * w1), bm.verts.new(p1 + side_d * w1)
                v2 = bm.verts.new(p2)
                f1 = bm.faces.new((v0L, v0R, v1R, v1L))
                f2 = bm.faces.new((v1L, v1R, v2))
                for f in (f1, f2):
                    f.material_index = 0
                    f.smooth = True
                    for l in f.loops:
                        l[uv_layer].uv = (0.5, 0.5)

        # Lush explosive spiky Yucca dagger blades in Fibonacci phyllotaxis (joshua_foliage)
        golden = math.radians(137.507764)
        for bi in range(n_blades):
            frac = bi / max(1, n_blades - 1)
            az = bi * golden + rng.uniform(-0.09, 0.09)
            # Reflexed lower skirt (-42 deg) -> wide horizontal radial starburst -> tight erect top spears (+85 deg)
            elev = math.radians(-42.0 + 127.0 * (frac ** 0.90)) + rng.uniform(-0.06, 0.06)
            b_len = radius * (0.82 + 0.32 * math.sin(frac * math.pi * 0.85)) * rng.uniform(0.90, 1.12)
            b_w = 0.056 * scale_h * (1.06 - 0.30 * frac)

            rad_dir = right * math.cos(az) + fwd * math.sin(az)
            side_dir = (-right * math.sin(az) + fwd * math.cos(az)).normalized()
            blade_dir = (rad_dir * math.cos(elev) + up * math.sin(elev)).normalized()
            blade_up = side_dir.cross(blade_dir).normalized()

            base = tip_pos + up * ((frac - 0.36) * 0.32 * scale_h) + rad_dir * (0.065 * (1.0 - 0.65 * frac))
            mid = base + blade_dir * (b_len * 0.54) + blade_up * (b_len * 0.05)
            tip = base + blade_dir * b_len + blade_up * (b_len * 0.11)

            k_depth = b_w * 0.48
            v0L = bm.verts.new(base - side_dir * b_w)
            v0C = bm.verts.new(base - blade_up * k_depth)
            v0R = bm.verts.new(base + side_dir * b_w)

            mw = b_w * 0.54
            v1L = bm.verts.new(mid - side_dir * mw)
            v1C = bm.verts.new(mid - blade_up * (k_depth * 0.65))
            v1R = bm.verts.new(mid + side_dir * mw)
            vTip = bm.verts.new(tip)

            for quad, (u0, u1) in (((v0L, v0C, v1C, v1L), (0.0, 0.5)), ((v0C, v0R, v1R, v1C), (0.5, 1.0))):
                f = bm.faces.new(quad)
                f.material_index = 1
                f.smooth = True
                f.loops[0][uv_layer].uv = (u0, 0.0)
                f.loops[1][uv_layer].uv = (u1, 0.0)
                f.loops[2][uv_layer].uv = (u1, 0.58)
                f.loops[3][uv_layer].uv = (u0, 0.58)
            for tri, (u0, u1) in (((v1L, v1C, vTip), (0.0, 0.5)), ((v1C, v1R, vTip), (0.5, 1.0))):
                f = bm.faces.new(tri)
                f.material_index = 1
                f.smooth = True
                f.loops[0][uv_layer].uv = (u0, 0.58)
                f.loops[1][uv_layer].uv = (u1, 0.58)
                f.loops[2][uv_layer].uv = (0.5, 1.0)

    # --- Sculpt Gnarled Main Trunk + Crooked Mojave Arms ---
    trunk_pts = [
        Vector((0.0, 0.0, 0.0)),
        Vector((0.09, -0.07, 0.85)),
        Vector((-0.07, 0.06, 1.65)),
        Vector((0.04, 0.02, 2.35)),
    ]
    fork0, _ = add_bark_limb(trunk_pts, 0.25, 0.19, n_stations=14, segs=10, flare_base=True, phase=0.2)

    rosette_tips = []

    # Primary Arm 1 (Left sweeping gnarled bough -> 3 terminal spikes)
    a1_pts = [
        fork0 - Vector((0, 0, 0.10)),
        fork0 + Vector((-0.68, -0.22, 0.42)),
        fork0 + Vector((-1.15, -0.14, 1.22)),
        fork0 + Vector((-1.02, 0.12, 1.98)),
    ]
    a1_mid, _ = add_bark_limb(a1_pts, 0.165, 0.125, n_stations=11, segs=9, phase=1.1)

    t1a, d1a = add_bark_limb(
        [a1_mid - Vector((0, 0, 0.06)), a1_mid + Vector((-0.65, -0.35, 0.42)), a1_mid + Vector((-0.82, -0.42, 1.38))],
        0.12, 0.095, n_stations=8, segs=8, phase=2.0,
    )
    rosette_tips.append((t1a, d1a, 0.68, 42, 1.15))

    t1b, d1b = add_bark_limb(
        [a1_mid - Vector((0, 0, 0.06)), a1_mid + Vector((0.18, 0.46, 0.54)), a1_mid + Vector((0.06, 0.56, 1.64))],
        0.12, 0.095, n_stations=8, segs=8, phase=2.8,
    )
    rosette_tips.append((t1b, d1b, 0.72, 44, 1.18))

    t1c, d1c = add_bark_limb(
        [a1_pts[2], a1_pts[2] + Vector((-0.78, 0.40, -0.08)), a1_pts[2] + Vector((-1.04, 0.52, 0.72))],
        0.115, 0.09, n_stations=7, segs=8, phase=3.4,
    )
    rosette_tips.append((t1c, d1c, 0.62, 38, 1.06))

    # Primary Arm 2 (Right iconic desert elbow -> 3 arms)
    a2_pts = [
        fork0 - Vector((0, 0, 0.12)),
        fork0 + Vector((0.76, 0.24, 0.34)),
        fork0 + Vector((1.30, 0.10, 1.00)),
        fork0 + Vector((1.18, -0.18, 1.82)),
    ]
    a2_mid, _ = add_bark_limb(a2_pts, 0.16, 0.12, n_stations=11, segs=9, phase=4.1)

    t2a, d2a = add_bark_limb(
        [a2_mid - Vector((0, 0, 0.06)), a2_mid + Vector((0.65, -0.24, 0.34)), a2_mid + Vector((0.86, -0.28, 1.24))],
        0.118, 0.092, n_stations=8, segs=8, phase=4.9,
    )
    rosette_tips.append((t2a, d2a, 0.68, 42, 1.14))

    t2b, d2b = add_bark_limb(
        [a2_mid - Vector((0, 0, 0.06)), a2_mid + Vector((-0.24, -0.50, 0.48)), a2_mid + Vector((-0.18, -0.64, 1.48))],
        0.115, 0.090, n_stations=8, segs=8, phase=5.6,
    )
    rosette_tips.append((t2b, d2b, 0.66, 40, 1.10))

    t2c, d2c = add_bark_limb(
        [a2_pts[1] + Vector((0.18, 0.06, 0.12)), a2_pts[1] + Vector((0.92, 0.58, 0.08)), a2_pts[1] + Vector((1.14, 0.74, 0.88))],
        0.11, 0.085, n_stations=7, segs=8, phase=6.2,
    )
    rosette_tips.append((t2c, d2c, 0.60, 38, 1.04))

    # Primary Arm 3 (Central/front crooked crown leader -> 2 tips)
    a3_pts = [
        fork0 - Vector((0, 0, 0.08)),
        fork0 + Vector((0.05, -0.54, 0.68)),
        fork0 + Vector((-0.16, -0.78, 1.62)),
    ]
    a3_mid, _ = add_bark_limb(a3_pts, 0.155, 0.118, n_stations=9, segs=9, phase=7.0)

    t3a, d3a = add_bark_limb(
        [a3_mid - Vector((0, 0, 0.06)), a3_mid + Vector((0.32, -0.44, 0.62)), a3_mid + Vector((0.26, -0.52, 1.64))],
        0.115, 0.092, n_stations=8, segs=8, phase=7.8,
    )
    rosette_tips.append((t3a, d3a, 0.72, 44, 1.18))

    t3b, d3b = add_bark_limb(
        [a3_mid - Vector((0, 0, 0.06)), a3_mid + Vector((-0.52, -0.24, 0.40)), a3_mid + Vector((-0.64, -0.14, 1.18))],
        0.11, 0.088, n_stations=7, segs=8, phase=8.5,
    )
    rosette_tips.append((t3b, d3b, 0.62, 38, 1.06))

    # Primary Arm 4 (Rear balancing limb)
    t4a, d4a = add_bark_limb(
        [fork0 - Vector((0, 0, 0.15)), fork0 + Vector((0.22, 0.82, 0.34)), fork0 + Vector((0.35, 1.14, 1.34)), fork0 + Vector((0.26, 1.08, 2.12))],
        0.14, 0.092, n_stations=9, segs=8, phase=9.2,
    )
    rosette_tips.append((t4a, d4a, 0.66, 40, 1.12))

    for tp, td, rad, nb, sc in rosette_tips:
        add_spiky_rosette(tp, td, radius=rad, n_blades=nb, scale_h=sc)

    min_z = min(v.co.z for v in bm.verts)
    for v in bm.verts:
        v.co.z -= min_z

    obj = create_mesh_object("MojaveJoshuaTree", bm, [mat_bark, mat_foliage])
    return [obj]


# ==============================================================================
# ASSET 4B: MOJAVE SANDSTONE ROCK OUTCROP - mojave_boulder_cluster.glb
# ==============================================================================
def _voronoi_rock_eval(p, scale=1.0):
    """
    Deterministic 3D Worley/Voronoi evaluator returning (f2_minus_f1, nearest_cell_dir).
    Enables true angular planar rock cleavage & fractured chiseled desert sandstone faces!
    """
    sp = p * scale
    ix, iy, iz = math.floor(sp.x), math.floor(sp.y), math.floor(sp.z)
    f1 = 1e9
    f2 = 1e9
    c1 = Vector((0, 0, 0))
    c2 = Vector((0, 0, 0))
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                cx, cy, cz = ix + dx, iy + dy, iz + dz
                h1 = math.sin(cx * 127.1 + cy * 311.7 + cz * 74.7) * 43758.5453
                h2 = math.sin(cx * 269.5 + cy * 183.3 + cz * 246.1) * 43758.5453
                h3 = math.sin(cx * 113.5 + cy * 271.9 + cz * 124.6) * 43758.5453
                cpos = Vector((cx + (h1 - math.floor(h1)), cy + (h2 - math.floor(h2)), cz + (h3 - math.floor(h3))))
                d = (sp - cpos).length_squared
                if d < f1:
                    f2, c2 = f1, c1
                    f1, c1 = d, cpos
                elif d < f2:
                    f2, c2 = d, cpos
    return math.sqrt(f2) - math.sqrt(f1), (c2 - c1)


def _stair_step(val, k=2.2, sharpness=0.22):
    """Crisp geologic staircase shelf function (receding mesa terraces, ZERO bulging pillows!)."""
    x = val * k
    fl = math.floor(x)
    fr = x - fl
    # Smooth-clamped ramp over [0..sharpness], flat horizontal shelf over [sharpness..1]
    t = max(0.0, min(1.0, fr / sharpness))
    s = t * t * (3.0 - 2.0 * t)
    return (fl + s) / k


def build_mojave_boulder_cluster():
    """
    Sculpted Multi-Tiered Stratified Mojave Sandstone Rock Outcrop (~4.0K-4.6K tris):
      - True angular fractured desert sandstone slabs (Vasquez Rocks / Red Rock Canyon style!)
      - Stepped receding sedimentary mesa ledges + crisp planar Voronoi cleavage faces
        + undercut wind-eroded bedding seams + multi-octave anisotropic Musgrave rock grit
      - Grounded flat base at Y=0, clean Smart UV [0,1], crisp weathered fracture creases!
    Material: desert_sandstone
    """
    mat_rock = get_or_create_material(
        "desert_sandstone",
        base_color=(0.35, 0.17, 0.10, 1.0),
        roughness=0.93,
        specular=0.20,
    )

    # 5 interlocked angular stratified desert sandstone formations (targeted strictly to ~4.1K-4.6K tris!):
    # (center, scale_xyz, rot_z_deg, dip_x, dip_y, strata_k, dec_ratio, seed_vec)
    rock_specs = [
        # 1. Hero tilted stratified sandstone butte monolith (~3.1m tall)
        (Vector((-0.42,  0.18, 1.48)), Vector((1.72, 1.26, 1.65)),  14.0, 0.19, -0.07, 1.95, 0.25, Vector((1.2, 3.4, 0.8))),
        # 2. Stepped slanted desert sandstone fin / ledge (asymmetric silhouette, ZERO boxy cube walls!)
        (Vector(( 1.32, -0.35, 0.82)), Vector((1.48, 1.05, 0.96)), -34.0, 0.21, -0.08, 2.35, 0.24, Vector((5.1, 1.7, 2.3))),
        # 3. Sharp fractured angular shoulder spire (~2.15m tall)
        (Vector((-1.58, -0.82, 1.02)), Vector((1.08, 0.92, 1.16)),  38.0, 0.19, -0.08, 2.05, 0.24, Vector((8.3, 4.2, 1.5))),
        # 4. Low foreground fractured talus boulder (~0.88m tall)
        (Vector(( 0.24, -1.42, 0.42)), Vector((0.96, 0.78, 0.48)),  -8.0, 0.16, -0.05, 2.55, 0.34, Vector((2.7, 7.1, 4.4))),
        # 5. Rear counterweight stratified sandstone ledge (~1.22m tall)
        (Vector(( 1.05,  1.12, 0.58)), Vector((1.06, 0.88, 0.66)),  26.0, 0.17, -0.06, 2.25, 0.34, Vector((6.4, 9.2, 3.1))),
    ]

    # Deterministic planar fracture planes per rock (chiseled desert slab slicing!)
    rng = random.Random(92252)
    rock_objs = []

    for ri, (center, sc, rot_deg, dip_x, dip_y, strata_k, dec_ratio, seed_v) in enumerate(rock_specs):
        # Build irregular chamfered hexagonal-prism slab cage (breaks cube symmetry!) -> Sub-D 3 -> Geological sculpting!
        bm = bmesh.new()
        bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            cap_tris=False,
            segments=7,
            radius1=1.22,
            radius2=0.82,
            depth=2.0,
        )
        for v in bm.verts:
            v.co.x *= 1.0 + 0.18 * math.sin(v.co.y * 2.1 + ri * 1.7)
            v.co.y *= 1.0 + 0.16 * math.cos(v.co.x * 2.3 + ri * 1.1)
            if v.co.z > 0 and v.co.x > 0:
                v.co.z *= 0.78  # natural stepped sloped mesa ridge
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.14, segments=1, affect="EDGES", clamp_overlap=True)
        obj = create_mesh_object(f"RockPart_{ri}", bm, [mat_rock])

        sub = obj.modifiers.new("Subsurf", "SUBSURF")
        sub.levels = 3
        sub.render_levels = 3
        apply_all_modifiers(obj)

        # Generate 6 crisp angled planar fracture cuts for authentic jagged rock face cleavage
        cut_planes = []
        for ci in range(6):
            ang = (ci / 6.0) * 2.0 * math.pi + rng.uniform(-0.32, 0.32)
            tilt = rng.uniform(0.14, 0.58)
            nrm = Vector((math.cos(ang), math.sin(ang), tilt)).normalized()
            dist = rng.uniform(0.58, 0.88)
            cut_planes.append((nrm, dist))

        bm_s = bmesh.new()
        bm_s.from_mesh(obj.data)
        bm_s.normal_update()
        rot_m = Euler((0.0, 0.0, math.radians(rot_deg)), "XYZ").to_matrix()

        for v in bm_s.verts:
            # 1. Apply planar rock slab cleavage in unit space BEFORE world stretch (creates crisp angular rock faces!)
            u_pt = v.co.copy()
            for nrm, dist in cut_planes:
                d_over = u_pt.dot(nrm) - dist
                if d_over > 0.0:
                    # Pull cleanly onto fractured planar rock face with slight organic roughness
                    u_pt -= nrm * (d_over * 0.82)

            p = Vector((u_pt.x * sc.x, u_pt.y * sc.y, u_pt.z * sc.z))
            p = (rot_m @ p) + center

            # 2. Tilted sedimentary strata coordinate
            h_strata = p.z + dip_x * p.x + dip_y * p.y

            # 3. Crisp stepped receding mesa strata (stepped inward shelves + razor bedding seam notches!)
            #    Monotonic step -> ZERO bulging pillows!!
            stepped_h = _stair_step(h_strata + 0.12 * noise.noise((p + seed_v) * 0.55), k=strata_k, sharpness=0.26)
            step_delta = stepped_h - h_strata  # crisp sawtooth terrace offset (-0.15..+0.15)
            # Thin horizontal wind-eroded shale seam groove at each bedding plane boundary
            seam_dist = abs(((h_strata * strata_k) % 1.0) - 0.14)
            seam_notch = -0.10 * math.exp(-((seam_dist / 0.07) ** 2))

            # 4. Crisp 3D Voronoi cellular joint cracks (F2-F1 sharp fracture fissures!)
            vor_d, _ = _voronoi_rock_eval(p + seed_v, scale=0.72)
            fissure = -0.14 * math.exp(-vor_d * 8.5)

            # 5. Anisotropic multi-octave Musgrave/FBM desert rock grain (stretched along bedding!)
            p_aniso = Vector((p.x * 0.55, p.y * 0.55, p.z * 1.65)) + seed_v
            fbm = (
                0.52 * noise.noise(p_aniso)
                + 0.30 * noise.noise(p_aniso * 2.3)
                + 0.18 * noise.noise(p_aniso * 4.8)
            )

            rad_xy = Vector((p.x - center.x, p.y - center.y, 0.0))
            rad_dir = rad_xy.normalized() if rad_xy.length > 1e-4 else Vector((1, 0, 0))

            # Apply crisp horizontal setback terraces + fracture fissures + subtle sandstone grain
            p += rad_dir * (step_delta * 0.38 + seam_notch + fissure + fbm * 0.16)
            p.z += (step_delta * 0.22 + fissure * 0.28 + fbm * 0.10)

            # Crisp flat wind-scoured mesa tabletop cap
            cap_z = center.z + sc.z * 0.78 - dip_x * (p.x - center.x) * 0.65
            if p.z > cap_z:
                p.z = cap_z + (p.z - cap_z) * 0.24

            if p.z < 0.0:
                p.z = 0.0
            v.co = p

        bm_s.normal_update()
        bm_s.to_mesh(obj.data)
        bm_s.free()

        dec = obj.modifiers.new("Decimate", "DECIMATE")
        dec.decimate_type = "COLLAPSE"
        dec.ratio = dec_ratio
        apply_all_modifiers(obj)
        rock_objs.append(obj)

    bpy.ops.object.select_all(action="DESELECT")
    for o in rock_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = rock_objs[0]
    bpy.ops.object.join()
    out_obj = bpy.context.view_layer.objects.active
    out_obj.name = "MojaveBoulderCluster"

    # Dial joined outcrop strictly into the ~3K-5K instancing budget (~4,350 tris) while keeping sharp strata ledges!
    cur_tris = count_tris_obj(out_obj)
    if cur_tris > 4500:
        dec_final = out_obj.modifiers.new("BudgetDecimate", "DECIMATE")
        dec_final.decimate_type = "COLLAPSE"
        dec_final.ratio = 4350.0 / float(cur_tris)
        apply_all_modifiers(out_obj)

    bm_f = bmesh.new()
    bm_f.from_mesh(out_obj.data)
    min_z = min(v.co.z for v in bm_f.verts)
    for v in bm_f.verts:
        v.co.z = max(0.0, v.co.z - min_z)
    # Crisp weathered geological fracture creases (35 deg sharp threshold) + Weighted Normals!
    mark_sharp_by_angle(bm_f, angle_deg=35.0)
    bm_f.to_mesh(out_obj.data)
    bm_f.free()

    apply_weighted_normals(out_obj, keep_sharp=True, weight=50)
    smart_uv_object(out_obj, angle_limit_deg=66.0, island_margin=0.015)

    return [out_obj]


# ==============================================================================
# ASSET 5: MODERN UTILITY WIND TURBINE - wind_turbine_modern.glb
# ==============================================================================
def _naca4_profile(m, p, t, n_half=10):
    """
    Generate true cambered NACA 4-digit airfoil cross-section points (chord normalized [-0.30..+0.70]).
    Leading edge at x = -0.30 (quarter-chord pitch axis at x = 0!), trailing edge at x = +0.70.
    Returns closed CCW loop of (x, y) coordinates.
    """
    # Cosine spacing for smooth rounded leading edge & crisp trailing edge
    xs = [0.5 * (1.0 - math.cos(math.pi * i / n_half)) for i in range(n_half + 1)]
    upper = []
    lower = []
    for x in xs:
        yt = 5.0 * t * (
            0.2969 * math.sqrt(max(0.0, x))
            - 0.1260 * x
            - 0.3516 * (x ** 2)
            + 0.2843 * (x ** 3)
            - 0.1036 * (x ** 4)
        )
        if p > 1e-4 and x < p:
            yc = (m / (p * p)) * (2.0 * p * x - x * x)
            dyc = (2.0 * m / (p * p)) * (p - x)
        elif p > 1e-4:
            yc = (m / ((1.0 - p) ** 2)) * ((1.0 - 2.0 * p) + 2.0 * p * x - x * x)
            dyc = (2.0 * m / ((1.0 - p) ** 2)) * (p - x)
        else:
            yc, dyc = 0.0, 0.0
        theta = math.atan(dyc)
        xu = x - yt * math.sin(theta) - 0.30
        yu = yc + yt * math.cos(theta)
        xl = x + yt * math.sin(theta) - 0.30
        yl = yc - yt * math.cos(theta)
        upper.append((xu, yu))
        lower.append((xl, yl))

    # Loop: TE -> upper -> LE -> lower -> back toward TE (excluding duplicate LE and TE)
    pts = list(reversed(upper)) + lower[1:-1]
    return pts


def build_wind_turbine_modern():
    """
    Sleek Aerodynamic Modern Utility Wind Turbine (~4.6K-5.6K tris):
      - Hub height = 22.0m, Rotor radius = 10.4m (real 3MW utility proportions!)
      - Tapered tubular steel tower with welded flange rings, bolted base collar,
        recessed steel access door & external steel access stairs w/ handrails
      - Chamfered aerodynamic fiberglass nacelle with yaw ring, rear cooling louvers,
        anemometer/wind-vane sensor mast & red FAA aviation beacon
      - Exported with SEPARATE CHILD NODE `RotorHub` at exact hub center (glTF (0, 22.0, +1.65))
        containing smooth rounded nose cone + 3 true lofted NACA airfoil-twisted tapered blades!
    Materials: turbine_white, turbine_steel, turbine_beacon
    """
    mat_white = get_or_create_material(
        "turbine_white",
        base_color=(0.88, 0.89, 0.91, 1.0),
        metallic=0.05,
        roughness=0.28,
        coat_weight=0.35,
        coat_roughness=0.14,
    )
    mat_steel = get_or_create_material(
        "turbine_steel",
        base_color=(0.36, 0.39, 0.42, 1.0),
        metallic=0.84,
        roughness=0.38,
    )
    mat_beacon = get_or_create_material(
        "turbine_beacon",
        base_color=(1.0, 0.08, 0.05, 1.0),
        roughness=0.14,
        emission_color=(1.0, 0.06, 0.04, 1.0),
        emission_strength=14.0,
    )

    hub_z = 22.0
    hub_y_blender = -1.65  # glTF +Z = +1.65m (facing approaching camera!)

    # ==========================================================================
    # PART A: STATIC TOWER + NACELLE (`WindTurbine`)
    # ==========================================================================
    bm_t = bmesh.new()

    # 1. Tapered Tubular Steel Tower (Z = 0.0 -> 21.15m, 24 radial segs)
    tower_zs = [0.0, 0.25, 0.30, 5.45, 5.55, 10.95, 11.05, 16.45, 16.55, 21.15]
    tower_frames = [
        (Vector((0, 0, z)), Vector((1, 0, 0)), Vector((0, 1, 0)), z / 21.15)
        for z in tower_zs
    ]
    n_tw = 24

    def tower_prof(t):
        r = 1.08 * (1.0 - 0.48 * (t ** 0.92))
        # Subtle bolted foundation base lip & welded section seam rings
        if t < 0.013:
            r += 0.14
        elif any(abs(t - seam) < 0.004 for seam in (5.5 / 21.15, 11.0 / 21.15, 16.5 / 21.15)):
            r += 0.025
        return [(r * math.cos(2 * math.pi * k / n_tw), r * math.sin(2 * math.pi * k / n_tw)) for k in range(n_tw)]

    add_loft_tube(bm_t, tower_frames, tower_prof, mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True, v_scale=4.0)

    # Bolted steel foundation ring + circumferential anchor bolts (turbine_steel)
    add_cylinder_strut(bm_t, (0, 0, 0.0), (0, 0, 0.24), 1.24, 1.22, segs=24, mat_idx=1)
    for bi in range(12):
        ang = 2.0 * math.pi * bi / 12.0
        bx, by = 1.16 * math.cos(ang), 1.16 * math.sin(ang)
        add_cylinder_strut(bm_t, (bx, by, 0.22), (bx, by, 0.34), 0.032, 0.032, segs=6, mat_idx=1)

    # Recessed industrial steel access door on front (-Y_blender = +Z_gltf) at Z = 0.92..2.82m
    door_y = -1.04
    add_beveled_box(bm_t, (0.0, door_y, 1.88), (0.94, 0.26, 1.96), bevel_w=0.025, mat_idx=1)
    # Recessed inner door panel & brushed handle
    add_beveled_box(bm_t, (0.0, door_y - 0.09, 1.88), (0.76, 0.12, 1.78), bevel_w=0.015, mat_idx=0)
    add_beveled_box(bm_t, (0.28, door_y - 0.17, 1.82), (0.04, 0.06, 0.22), bevel_w=0.008, mat_idx=1)

    # External Galvanized Steel Access Stairs + Landing Platform + Handrails (Z = 0 -> 0.90m)
    plat_y = -1.46
    plat_z = 0.88
    add_beveled_box(bm_t, (0.0, plat_y, plat_z), (1.18, 0.88, 0.08), bevel_w=0.012, mat_idx=1)
    # Support legs under landing
    for sx in (-0.54, 0.54):
        add_cylinder_strut(bm_t, (sx, plat_y - 0.38, 0.0), (sx, plat_y - 0.38, plat_z), 0.036, 0.036, segs=6, mat_idx=1)
    # Stair stringer beams descending toward +X side from landing to ground
    for sy in (plat_y - 0.34, plat_y + 0.34):
        add_cylinder_strut(bm_t, (0.56, sy, plat_z), (1.72, sy, 0.04), 0.036, 0.036, segs=6, mat_idx=1)
        # Stair handrails
        add_cylinder_strut(bm_t, (0.56, sy, plat_z + 0.96), (1.72, sy, 0.98), 0.024, 0.024, segs=6, mat_idx=1)
        add_cylinder_strut(bm_t, (1.72, sy, 0.0), (1.72, sy, 0.98), 0.024, 0.024, segs=6, mat_idx=1)
        add_cylinder_strut(bm_t, (0.56, sy, plat_z), (0.56, sy, plat_z + 0.96), 0.024, 0.024, segs=6, mat_idx=1)
    # 5 crisp steel stair treads
    for si in range(5):
        f = (si + 0.5) / 5.0
        tx = 0.56 + f * (1.72 - 0.56)
        tz = plat_z * (1.0 - f) + 0.04
        add_beveled_box(bm_t, (tx, plat_y, tz), (0.24, 0.68, 0.035), bevel_w=0.005, mat_idx=1)
    # Landing safety guardrails (front & left side)
    add_cylinder_strut(bm_t, (-0.56, plat_y - 0.38, plat_z), (-0.56, plat_y - 0.38, plat_z + 0.96), 0.024, 0.024, segs=6, mat_idx=1)
    add_cylinder_strut(bm_t, (-0.56, plat_y + 0.34, plat_z), (-0.56, plat_y + 0.34, plat_z + 0.96), 0.024, 0.024, segs=6, mat_idx=1)
    add_cylinder_strut(bm_t, (-0.56, plat_y - 0.38, plat_z + 0.96), (0.56, plat_y - 0.38, plat_z + 0.96), 0.024, 0.024, segs=6, mat_idx=1)
    add_cylinder_strut(bm_t, (-0.56, plat_y - 0.38, plat_z + 0.96), (-0.56, plat_y + 0.34, plat_z + 0.96), 0.024, 0.024, segs=6, mat_idx=1)

    # 2. Machined Steel Yaw Bearing Collar (Z = 21.05..21.35m)
    add_cylinder_strut(bm_t, (0, 0, 21.05), (0, 0, 21.38), 0.68, 0.68, segs=20, mat_idx=1)

    # 3. Chamfered Aerodynamic Fiberglass Nacelle (runs from front Y = -1.25 to rear Y = +2.85, centered Z = 22.0m)
    nac_stations = [
        # (y_pos, half_w, half_h, z_off, corner_r)
        (-1.26, 0.64, 0.64,  0.00, 0.45),  # Front circular-chamfered hub throat
        (-0.92, 0.84, 0.78,  0.04, 0.32),  # Forward shoulder transition
        (-0.20, 0.94, 0.88,  0.08, 0.24),  # Main generator housing bay
        ( 1.25, 0.96, 0.90,  0.10, 0.22),  # Mid-rear aerodynamic body
        ( 2.35, 0.88, 0.82,  0.12, 0.24),  # Rear taper
        ( 2.78, 0.72, 0.68,  0.10, 0.28),  # Rear beveled tail cap
    ]
    nac_frames = [
        (Vector((0, st[0], hub_z + st[3])), Vector((1, 0, 0)), Vector((0, 0, 1)), i / (len(nac_stations) - 1))
        for i, st in enumerate(nac_stations)
    ]

    def rounded_rect_prof(hw, hh, cr, segs_corner=3):
        cr = min(cr, hw * 0.95, hh * 0.95)
        pts = []
        corners = [
            ( hw - cr,  hh - cr, 0.0),
            (-hw + cr,  hh - cr, math.pi * 0.5),
            (-hw + cr, -hh + cr, math.pi),
            ( hw - cr, -hh + cr, math.pi * 1.5),
        ]
        for cx, cy, a0 in corners:
            for k in range(segs_corner + 1):
                ang = a0 + (k / segs_corner) * (math.pi * 0.5)
                pts.append((cx + cr * math.cos(ang), cy + cr * math.sin(ang)))
        return pts

    # Loft nacelle shell across exact station indices
    nac_station_idx = [0]

    def nac_prof_fn(t):
        idx = int(round(t * (len(nac_stations) - 1)))
        _, hw, hh, _, cr = nac_stations[idx]
        return rounded_rect_prof(hw, hh, cr, segs_corner=3)

    add_loft_tube(bm_t, nac_frames, nac_prof_fn, mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True)

    # Rear recessed cooling radiator louvre bay (turbine_steel)
    add_beveled_box(bm_t, (0.0, 2.76, hub_z + 0.14), (1.02, 0.12, 0.72), bevel_w=0.02, mat_idx=1)
    for lz in (-0.22, -0.07, 0.08, 0.23):
        add_beveled_box(bm_t, (0.0, 2.82, hub_z + 0.14 + lz), (0.90, 0.05, 0.055), bevel_w=0.008, mat_idx=1)

    # Rooftop maintenance hatch & aerodynamic cooling shroud atop nacelle
    add_beveled_box(bm_t, (0.0, 1.35, hub_z + 1.02), (1.18, 1.48, 0.24), bevel_w=0.05, mat_idx=0)
    add_beveled_box(bm_t, (0.0, 1.35, hub_z + 1.14), (0.92, 1.18, 0.06), bevel_w=0.015, mat_idx=1)

    # Anemometer / Wind-Vane Sensor Mast & FAA Aviation Warning Beacon on rear roof
    mast_y = 2.38
    mast_z0 = hub_z + 0.92
    add_cylinder_strut(bm_t, (0.0, mast_y, mast_z0), (0.0, mast_y, mast_z0 + 1.48), 0.036, 0.024, segs=8, mat_idx=1)
    # Horizontal meteorological sensor crossbar + cup-anemometer & wind-vane pods
    add_cylinder_strut(bm_t, (-0.52, mast_y, mast_z0 + 1.10), (0.52, mast_y, mast_z0 + 1.10), 0.018, 0.018, segs=6, mat_idx=1)
    add_cylinder_strut(bm_t, (-0.52, mast_y, mast_z0 + 1.10), (-0.52, mast_y, mast_z0 + 1.28), 0.016, 0.045, segs=8, mat_idx=1)
    add_beveled_box(bm_t, (0.52, mast_y + 0.12, mast_z0 + 1.22), (0.03, 0.26, 0.14), bevel_w=0.005, mat_idx=1)

    # Glowing Red FAA Aviation Warning Beacons (top of mast + front nacelle crown)
    add_cylinder_strut(bm_t, (0.0, mast_y, mast_z0 + 1.44), (0.0, mast_y, mast_z0 + 1.66), 0.085, 0.065, segs=10, mat_idx=2)
    add_cylinder_strut(bm_t, (0.0, 0.10, hub_z + 0.96), (0.0, 0.10, hub_z + 1.18), 0.075, 0.055, segs=10, mat_idx=2)

    # Short front rotor drive shaft collar emerging from nacelle toward RotorHub
    add_cylinder_strut(bm_t, (0.0, -1.20, hub_z), (0.0, hub_y_blender + 0.12, hub_z), 0.42, 0.40, segs=16, mat_idx=1)

    mark_sharp_by_angle(bm_t, angle_deg=42.0)
    tower_obj = create_mesh_object("WindTurbineTower", bm_t, [mat_white, mat_steel, mat_beacon])
    apply_weighted_normals(tower_obj, keep_sharp=True, weight=50)

    # ==========================================================================
    # PART B: SEPARATE CHILD NODE `RotorHub` AT EXACT HUB CENTER (0, -1.65, 22.0)
    #         Local geometry spins cleanly around Blender Y axis == glTF Z axis!
    # ==========================================================================
    bm_r = bmesh.new()

    # 1. Aerodynamic Rounded Spinner Nose Cone (extends from Y_local=+0.22 to Y_local=-1.48 along -Y_blender = +Z_gltf!)
    nose_stations = 10
    nose_segs = 20
    nose_frames = []
    for si in range(nose_stations):
        u = si / (nose_stations - 1)  # 0 = rear base (+0.22), 1 = rounded nose tip (-1.42)
        y_loc = 0.24 - 1.66 * u
        nose_frames.append((Vector((0, y_loc, 0)), Vector((1, 0, 0)), Vector((0, 0, 1)), u))

    def nose_prof(u):
        # Smooth aerodynamic ellipsoidal ogive spinner
        r = 0.72 * math.sqrt(max(0.002, 1.0 - (u ** 2.15)))
        if u > 0.99:
            r = 0.025
        return [(r * math.cos(2 * math.pi * k / nose_segs), r * math.sin(2 * math.pi * k / nose_segs)) for k in range(nose_segs)]

    add_loft_tube(bm_r, nose_frames, nose_prof, mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True)

    # 2. 3 True Lofted NACA Airfoil-Twisted Tapered Fiberglass Rotor Blades!
    # Spaced exact 120 deg in local XZ plane (glTF XY plane!) so rotation around Z_gltf spins smoothly!
    base_airfoil_thick = _naca4_profile(m=0.04, p=0.40, t=0.24, n_half=9)  # 18 profile points
    base_airfoil_thin = _naca4_profile(m=0.04, p=0.40, t=0.11, n_half=9)
    n_prof = len(base_airfoil_thick)
    circle_prof = [
        (0.5 * math.cos(2.0 * math.pi * k / n_prof), 0.5 * math.sin(2.0 * math.pi * k / n_prof))
        for k in range(n_prof)
    ]

    blade_len = 10.40
    # Radial span stations (fraction of blade_len, chord_m, pitch_twist_deg, airfoil_blend, thin_blend, prebend_y)
    blade_stations = [
        (0.055, 0.44, 20.0, 0.00, 0.00,  0.00),  # Circular root flange inside hub
        (0.095, 0.46, 19.5, 0.15, 0.00,  0.00),  # Root neck
        (0.145, 0.68, 17.5, 0.62, 0.00, -0.01),  # Transition to airfoil
        (0.210, 0.90, 14.5, 1.00, 0.05, -0.02),  # Max chord shoulder!
        (0.300, 0.84, 11.2, 1.00, 0.22, -0.04),
        (0.420, 0.72,  8.0, 1.00, 0.45, -0.07),
        (0.560, 0.58,  5.5, 1.00, 0.68, -0.11),
        (0.700, 0.45,  3.8, 1.00, 0.84, -0.16),
        (0.830, 0.32,  2.4, 1.00, 0.94, -0.21),
        (0.935, 0.20,  1.6, 1.00, 1.00, -0.26),  # Tapered aerodynamic tip
        (0.985, 0.11,  1.2, 1.00, 1.00, -0.29),
        (1.000, 0.03,  1.0, 1.00, 1.00, -0.30),  # Sleek rounded wingtip
    ]

    for b_idx in range(3):
        b_ang = b_idx * (2.0 * math.pi / 3.0)
        # Radial direction in local XZ plane (glTF XY plane)
        rad_v = Vector((math.sin(b_ang), 0.0, math.cos(b_ang)))
        tang_v = Vector((math.cos(b_ang), 0.0, -math.sin(b_ang)))  # chord-direction tangent in rotor plane
        ax_v = Vector((0.0, -1.0, 0.0))  # forward upwind axis (glTF +Z)

        # Machined steel pitch-bearing collar ring at blade root
        add_cylinder_strut(bm_r, rad_v * 0.54, rad_v * 0.80, 0.27, 0.25, segs=14, mat_idx=1)

        b_frames = []
        for si, (sf, chord, twist_deg, ab, tb, prebend) in enumerate(blade_stations):
            pos = rad_v * (sf * blade_len) + ax_v * (-prebend)
            # Local frame: right = tang_v (rotor sweep plane), up = ax_v (wind axis)
            b_frames.append((pos, tang_v, ax_v, si / (len(blade_stations) - 1)))

        def blade_prof_fn(t):
            si = int(round(t * (len(blade_stations) - 1)))
            _, chord, twist_deg, ab, tb, _ = blade_stations[si]
            tw = math.radians(twist_deg)
            ct, st = math.cos(tw), math.sin(tw)
            pts = []
            for k in range(n_prof):
                cx, cy = circle_prof[k]
                ax1, ay1 = base_airfoil_thick[k]
                ax2, ay2 = base_airfoil_thin[k]
                ax_m = ax1 * (1.0 - tb) + ax2 * tb
                ay_m = ay1 * (1.0 - tb) + ay2 * tb
                px = (cx * (1.0 - ab) + ax_m * ab) * chord
                py = (cy * (1.0 - ab) + ay_m * ab) * chord
                # Apply true aerodynamic pitch twist around quarter-chord pitch axis
                rx = px * ct - py * st
                ry = px * st + py * ct
                pts.append((rx, ry))
            return pts

        # Keep sharp trailing edge seam (index 0 in _naca4_profile is TE!)
        add_loft_tube(
            bm_r,
            b_frames,
            blade_prof_fn,
            mat_idx=0,
            cap_start=True,
            cap_end=True,
            smooth_ring=True,
            sharp_profile_indices=[0],
            v_scale=1.0,
        )

    mark_sharp_by_angle(bm_r, angle_deg=48.0)
    rotor_obj = create_mesh_object("RotorHub", bm_r, [mat_white, mat_steel])
    rotor_obj.location = Vector((0.0, hub_y_blender, hub_z))
    rotor_obj.parent = tower_obj
    apply_weighted_normals(rotor_obj, keep_sharp=True, weight=50)

    return [tower_obj, rotor_obj]


# ==============================================================================
# ASSET 6: OUTRUN ARCHITECTURAL HIGHWAY LAMP + BARRIER - outrun_highway_lamp.glb
# ==============================================================================
def build_outrun_highway_lamp():
    """
    Sleek Architectural Retro-Futuristic Curved Highway Streetlamp + Sculpted Concrete
    Roadside Barrier Module with Recessed Reflector Studs (~2.3K-2.8K tris):
      - Seamless 8m modular concrete barrier (Z in [-4, +4]) with beveled architectural
        crash profile, horizontal shadow reveal channel & integrated central lamp plinth
      - Recessed highway cat-eye reflector studs along barrier reveal & road toe
      - Swept aero-foil curved cantilever streetlamp arching cleanly toward -X (over road)
        with bolted base gussets, decorative curved strut brace, and ribbed wedge luminaire!
    Materials: lamp_pole, lamp_glow, barrier_concrete
    """
    mat_pole = get_or_create_material(
        "lamp_pole",
        base_color=(0.20, 0.22, 0.27, 1.0),
        metallic=0.84,
        roughness=0.32,
    )
    mat_glow = get_or_create_material(
        "lamp_glow",
        base_color=(1.0, 0.86, 0.72, 1.0),
        roughness=0.12,
        emission_color=(1.0, 0.62, 0.36, 1.0),
        emission_strength=10.5,
    )
    mat_conc = get_or_create_material(
        "barrier_concrete",
        base_color=(0.48, 0.46, 0.50, 1.0),
        roughness=0.84,
        specular=0.28,
    )

    bm = bmesh.new()

    # 1. Sculpted Architectural Concrete Roadside Barrier Module (8.0m long along Blender Y in [-4, +4])
    # Road faces -X! Profile has sloped crash toe, crisp recessed reflector channel, chamfered coping!
    barrier_prof = [
        (-0.36, 0.00),  # road-side bottom toe
        (-0.36, 0.12),  # low curb face
        (-0.22, 0.34),  # lower F-batter knee
        (-0.18, 0.64),  # mid wall below reveal
        (-0.12, 0.68),  # recessed shadow/reflector channel lower lip
        (-0.12, 0.82),  # recessed shadow/reflector channel upper lip
        (-0.17, 0.86),  # upper lip overhang
        (-0.14, 1.02),  # top inner chamfer
        ( 0.24, 1.02),  # flat top coping
        ( 0.32, 0.94),  # outer top bevel
        ( 0.36, 0.00),  # outer back wall
    ]
    b_ys = [-4.0, -3.0, -1.0, 0.0, 1.0, 3.0, 4.0]
    b_frames = [
        (Vector((0.0, y, 0.0)), Vector((1.0, 0.0, 0.0)), Vector((0.0, 0.0, 1.0)), (y + 4.0) / 8.0)
        for y in b_ys
    ]
    add_loft_tube(
        bm,
        b_frames,
        lambda _t: barrier_prof,
        mat_idx=2,
        cap_start=True,
        cap_end=True,
        smooth_ring=False,
        v_scale=2.0,
    )

    # Integrated stepped architectural concrete lamp plinth boss centered at Y = 0
    add_beveled_box(bm, (0.04, 0.0, 0.68), (0.68, 1.34, 1.36), bevel_w=0.045, bevel_segs=1, mat_idx=2)
    add_beveled_box(bm, (0.04, 0.0, 1.42), (0.54, 0.96, 0.16), bevel_w=0.03, bevel_segs=1, mat_idx=2)

    # 2. Recessed Highway Reflector Studs (in barrier reveal channel + curb toe cat-eyes!)
    for ry in (-3.0, -1.25, 1.25, 3.0):
        # Upper channel recessed metallic reflector bezel + glowing angled prism lens
        add_beveled_box(bm, (-0.15, ry, 0.75), (0.06, 0.26, 0.10), bevel_w=0.01, mat_idx=0)
        add_beveled_box(bm, (-0.175, ry, 0.75), (0.03, 0.18, 0.06), bevel_w=0.006, mat_idx=1)
        # Road-toe cat-eye highway stud housing + reflector lens
        add_beveled_box(bm, (-0.36, ry, 0.06), (0.09, 0.14, 0.045), bevel_w=0.008, mat_idx=0)
        add_beveled_box(bm, (-0.395, ry, 0.068), (0.035, 0.095, 0.028), bevel_w=0.005, mat_idx=1)

    # 3. Sleek Architectural Retro-Futuristic Curved Highway Streetlamp (lamp_pole + lamp_glow)
    # Bolted steel base flange + twin aero stiffening fins atop plinth (Z = 1.50m)
    add_beveled_box(bm, (0.04, 0.0, 1.54), (0.42, 0.54, 0.08), bevel_w=0.015, mat_idx=0)
    for gy in (-0.18, 0.18):
        add_beveled_box(bm, (0.04, gy, 1.82), (0.28, 0.035, 0.48), bevel_w=0.008, mat_idx=0)
    # 4 corner base anchor bolts
    for bx in (-0.12, 0.20):
        for by in (-0.21, 0.21):
            add_cylinder_strut(bm, (bx, by, 1.57), (bx, by, 1.64), 0.022, 0.022, segs=6, mat_idx=0)

    # Sweeping curved aero-blade davit pole arching smoothly up to Z = 7.42m and cantilevering to X = -2.35m!
    pole_ctrl = []
    n_pole = 24
    for i in range(n_pole):
        u = i / (n_pole - 1)
        if u < 0.52:
            # Smooth vertical-to-gentle-cant upward rise
            t = u / 0.52
            px = 0.04 - 0.18 * (t ** 2.2)
            pz = 1.56 + 4.35 * t
        else:
            # Graceful Syd-Mead architectural sweep arching smoothly inward over roadway
            t = (u - 0.52) / 0.48
            ang = t * math.pi * 0.58
            px = -0.14 - 2.22 * (1.0 - math.cos(ang)) ** 0.88
            pz = 5.91 + 1.52 * math.sin(ang) - 0.26 * (t ** 2.6)
        pole_ctrl.append(Vector((px, 0.0, pz)))

    p_frames = compute_parallel_transport_frames(pole_ctrl, initial_up=Vector((0, 1, 0)))
    n_pseg = 12

    def aero_pole_prof(u):
        # Tapered chamfered elliptical aero-blade cross-section (sleeker along flow)
        rx = (0.145 * (1.0 - 0.54 * (u ** 0.85)))
        ry = (0.095 * (1.0 - 0.44 * (u ** 0.85)))
        pts = []
        for k in range(n_pseg):
            ang = 2.0 * math.pi * k / n_pseg
            # Slightly flattened diamond-ellipse retro-futuristic aero section
            c, s = math.cos(ang), math.sin(ang)
            cx = rx * (abs(c) ** 0.85) * (1.0 if c >= 0 else -1.0)
            sy = ry * (abs(s) ** 0.85) * (1.0 if s >= 0 else -1.0)
            pts.append((cx, sy))
        return pts

    add_loft_tube(bm, p_frames, aero_pole_prof, mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True, v_scale=3.0)

    # Decorative architectural curved tension brace + collar ring under upper cantilever elbow
    collar_pt = pole_ctrl[11]
    add_beveled_box(bm, (collar_pt.x, 0.0, collar_pt.z), (0.28, 0.22, 0.14), bevel_w=0.02, mat_idx=0)
    add_cylinder_strut(bm, pole_ctrl[10] + Vector((-0.05, 0, 0)), pole_ctrl[17] + Vector((0, 0, -0.04)), 0.026, 0.022, segs=8, mat_idx=0)

    # Sculpted Retro-Futuristic Aerodynamic Wedge Luminaire Head at cantilever tip!
    tip = pole_ctrl[-1]
    head_pts = [
        tip + Vector(( 0.08, 0.0,  0.03)),
        tip + Vector((-0.26, 0.0,  0.06)),
        tip + Vector((-0.78, 0.0,  0.02)),
        tip + Vector((-1.12, 0.0, -0.05)),
    ]
    h_frames = compute_parallel_transport_frames(head_pts, initial_up=Vector((0, 0, 1)))

    def wedge_head_prof(u):
        w = 0.09 + 0.17 * math.sin(max(0.08, min(0.96, u)) * math.pi * 0.86)
        h = 0.06 + 0.045 * math.sin(max(0.1, min(0.95, u)) * math.pi)
        # Sleek beveled retro-futuristic wedge profile (flat recessed lens belly, sculpted ridge top)
        return [
            (-w, -h * 0.35),
            ( w, -h * 0.35),
            ( w * 0.92, h * 0.45),
            ( w * 0.55, h * 0.95),
            (-w * 0.55, h * 0.95),
            (-w * 0.92, h * 0.45),
        ]

    add_loft_tube(bm, h_frames, wedge_head_prof, mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True)

    # 5 Dorsal Heat-Sink Cooling Fins atop luminaire housing
    for fi in range(-2, 3):
        fy = fi * 0.055
        add_beveled_box(
            bm,
            center=(tip.x - 0.52, fy, tip.z + 0.10),
            size=(0.66 - abs(fi) * 0.08, 0.016, 0.036),
            bevel_w=0.004,
            mat_idx=0,
            rot_euler=(0.0, math.radians(-5.0), 0.0),
        )

    # Recessed glowing curved LED/vapor diffuser lens + sleek side accent light slit (lamp_glow)
    add_beveled_box(
        bm,
        center=(tip.x - 0.56, 0.0, tip.z - 0.028),
        size=(0.76, 0.34, 0.042),
        bevel_w=0.012,
        mat_idx=1,
        rot_euler=(0.0, math.radians(-5.0), 0.0),
    )
    for sy in (-0.23, 0.23):
        add_beveled_box(
            bm,
            center=(tip.x - 0.52, sy, tip.z + 0.02),
            size=(0.62, 0.022, 0.024),
            bevel_w=0.005,
            mat_idx=1,
            rot_euler=(0.0, math.radians(-5.0), 0.0),
        )

    mark_sharp_by_angle(bm, angle_deg=44.0)
    obj = create_mesh_object("OutrunHighwayLamp", bm, [mat_pole, mat_glow, mat_conc])
    apply_weighted_normals(obj, keep_sharp=True, weight=50)
    return [obj]


# ==============================================================================
# MANDATORY STUDIO CONTACT SHEET RENDERER (1800x1000 CYCLES + OIDN)
# ==============================================================================
# Compact 5x7 uppercase bitmap font for clean crisp studio tile labels via numpy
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


def draw_text(img_rgba, text, x0, y0, scale=2, color=(0.95, 0.96, 0.98, 1.0)):
    """Draw crisp bitmap text onto top-down numpy float32 RGBA image (H, W, 4)."""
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


def setup_studio_render(tile_w=450, tile_h=500, samples=32):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transparent_max_bounces = 4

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

    # Studio twilight-gradient sky world
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 0.85
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.045, 0.052, 0.088, 1.0)
    ramp.color_ramp.elements[1].position = 0.55
    ramp.color_ramp.elements[1].color = (0.14, 0.16, 0.24, 1.0)
    e2 = ramp.color_ramp.elements.new(0.18)
    e2.color = (0.20, 0.12, 0.18, 1.0)  # Subtle warm LA dusk horizon glow!
    nt.links.new(tex_coord.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Studio Matte Floor Disc
    bpy.ops.mesh.primitive_circle_add(vertices=48, radius=140.0, fill_type="NGON", location=(0, 0, -0.004))
    floor = bpy.context.active_object
    floor.name = "StudioFloor"
    f_mat = get_or_create_material("studio_floor", base_color=(0.085, 0.092, 0.115, 1.0), roughness=0.78, specular=0.25)
    floor.data.materials.append(f_mat)

    # 3-Point Cinematic Studio Lighting (Key Sun + Cool Sky Fill + Warm Golden Rim)
    def add_sun(name, rot_deg, energy, color, angle_deg=3.0):
        ldata = bpy.data.lights.new(name, type="SUN")
        ldata.energy = energy
        ldata.color = color
        ldata.angle = math.radians(angle_deg)
        lobj = bpy.data.objects.new(name, ldata)
        lobj.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
        scene.collection.objects.link(lobj)
        return lobj

    add_sun("KeySun", (52, 14, -38), 3.6, (1.0, 0.93, 0.84), angle_deg=3.5)
    add_sun("FillSun", (40, -18, 128), 1.35, (0.64, 0.78, 1.0), angle_deg=14.0)
    add_sun("RimSun", (68, 8, 168), 2.1, (1.0, 0.72, 0.44), angle_deg=5.0)

    # Camera
    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.lens = 42.0
    cam_data.clip_start = 0.05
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


def render_tile_rgba(tmp_path, tile_w=450, tile_h=500):
    bpy.context.scene.render.filepath = tmp_path
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(tmp_path)
    arr = np.array(img.pixels[:], dtype=np.float32).reshape((tile_h, tile_w, 4))
    bpy.data.images.remove(img)
    # Flip vertically from Blender bottom-up to standard top-down for layout compositing
    return np.flipud(arr).copy()


def render_contact_sheet(asset_reports):
    """Render 4x2 = 8 studio tiles (1800x1000) showing all 7 GLBs + 1 combined LA highway corridor shot!"""
    tile_w, tile_h = 450, 500
    tmp_tile = "/tmp/homepage_studio_tile.png"

    tile_specs = [
        # (filename_or_combo, label, cam_pos_blender, target_blender, lens)
        ("la_palm_tree.glb",           "1. LA PALM TREE",        (12.2, -17.5, 9.5),   (0.5,  0.0, 7.7),  40.0),
        ("la_viaduct_bay.glb",         "2. LA VIADUCT BAY",      (15.2, -28.0, 11.2),  (0.0,  0.5, 4.6),  32.0),
        ("la_highway_gantry.glb",      "3. LA HIGHWAY GANTRY",   (12.8, -26.5, 9.2),   (0.0,  0.0, 4.8),  34.0),
        ("mojave_joshua_tree.glb",     "4. MOJAVE JOSHUA TREE",  ( 6.4,  -8.6, 4.3),   (0.0,  0.0, 3.1),  42.0),
        ("mojave_boulder_cluster.glb", "5. MOJAVE BOULDERS",     ( 4.8,  -6.4, 3.0),   (0.0, -0.1, 1.18), 44.0),
        ("wind_turbine_modern.glb",    "6. MODERN WIND TURBINE", (24.5, -42.5, 17.8),  (0.0,  0.0, 15.8), 38.0),
        ("outrun_highway_lamp.glb",    "7. OUTRUN HIGHWAY LAMP", (-7.6,  -8.6, 5.2),   (-0.8, 0.0, 3.5),  40.0),
        ("__COMBINED_LA__",            "8. LA CORRIDOR CHECK",   ( 2.8, -19.5, 3.6),   (0.0,  8.0, 4.6),  30.0),
    ]

    tri_lookup = {r["file"]: r["tris"] for r in asset_reports}
    canvas = np.zeros((tile_h * 2, tile_w * 4, 4), dtype=np.float32)
    canvas[:, :, 3] = 1.0

    for idx, (fname, title, cam_pos, target, lens) in enumerate(tile_specs):
        clear_scene()
        cam_obj = setup_studio_render(tile_w=tile_w, tile_h=tile_h, samples=32)

        if fname == "__COMBINED_LA__":
            # Load 2 tiled viaduct bays (Y=0 and Y=+16) + 1 gantry + 2 roadside palms to verify seamless tiling & clearance!
            for y_off in (0.0, 16.0):
                bpy.ops.import_scene.gltf(filepath=os.path.join(OUT_MODELS_DIR, "la_viaduct_bay.glb"))
                for o in bpy.context.selected_objects:
                    if o.parent is None:
                        o.location.y += y_off
            bpy.ops.import_scene.gltf(filepath=os.path.join(OUT_MODELS_DIR, "la_highway_gantry.glb"))
            for o in bpy.context.selected_objects:
                if o.parent is None:
                    o.location.y += 8.0
            for px, py, rz in ((-13.2, 4.0, 0.3), (13.2, 11.0, 2.8)):
                bpy.ops.import_scene.gltf(filepath=os.path.join(OUT_MODELS_DIR, "la_palm_tree.glb"))
                for o in bpy.context.selected_objects:
                    if o.parent is None:
                        o.location = Vector((px, py, 0.0))
                        o.rotation_euler.z = rz
            sub_caption = "2X16M VIADUCT + GANTRY + PALMS"
        else:
            bpy.ops.import_scene.gltf(filepath=os.path.join(OUT_MODELS_DIR, fname))
            sub_caption = f"{tri_lookup[fname]:,} TRIS"

        point_camera(cam_obj, cam_pos, target, lens=lens)
        tile_arr = render_tile_rgba(tmp_tile, tile_w=tile_w, tile_h=tile_h)

        # Crisp dark translucent caption ribbon at bottom of tile
        tile_arr[tile_h - 46 : tile_h, :, :3] *= 0.25
        tile_arr[tile_h - 47 : tile_h - 46, :, :3] = (0.85, 0.52, 0.26)
        draw_text(tile_arr, title, 12, tile_h - 38, scale=2, color=(0.98, 0.96, 0.92, 1.0))
        draw_text(tile_arr, sub_caption, 12, tile_h - 17, scale=1, color=(0.95, 0.72, 0.42, 1.0))

        # Thin hairline grid divider
        tile_arr[0:2, :, :3] = (0.18, 0.20, 0.28)
        tile_arr[:, 0:2, :3] = (0.18, 0.20, 0.28)

        row = idx // 4
        col = idx % 4
        canvas[row * tile_h : (row + 1) * tile_h, col * tile_w : (col + 1) * tile_w] = tile_arr

    # Save 1800x1000 PNG via Blender Image API (flip back to Blender bottom-up!)
    out_img = bpy.data.images.new("ContactSheet", width=tile_w * 4, height=tile_h * 2, alpha=True)
    out_img.pixels.foreach_set(np.flipud(canvas).ravel())
    out_img.filepath_raw = SHEET_PATH
    out_img.file_format = "PNG"
    out_img.save()
    print(f"\n[CONTACT SHEET SAVED] {SHEET_PATH} ({tile_w * 4}x{tile_h * 2})")


# ==============================================================================
# MAIN PIPELINE EXECUTION
# ==============================================================================
def main():
    builders = [
        ("la_palm_tree.glb",           build_la_palm_tree),
        ("la_viaduct_bay.glb",         build_la_viaduct_bay),
        ("la_highway_gantry.glb",      build_la_highway_gantry),
        ("mojave_joshua_tree.glb",     build_mojave_joshua_tree),
        ("mojave_boulder_cluster.glb", build_mojave_boulder_cluster),
        ("wind_turbine_modern.glb",    build_wind_turbine_modern),
        ("outrun_highway_lamp.glb",    build_outrun_highway_lamp),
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
            f"[EXPORTED] {info['file']:28s} | tris={info['tris']:5d} | "
            f"size={info['bytes']/1024:6.1f}KB | uv={info['has_uv']} | "
            f"min={info['bbox_min']} max={info['bbox_max']} | "
            f"mats={info['materials']} | nodes={info['nodes']}"
        )

    # Extra strict verification on wind_turbine_modern.glb RotorHub child node!
    wt = next(r for r in reports if r["file"] == "wind_turbine_modern.glb")
    wt_nodes = wt["gltf"].get("nodes", [])
    hub_node = next((n for n in wt_nodes if n.get("name") == "RotorHub"), None)
    if hub_node is None:
        raise RuntimeError("wind_turbine_modern.glb missing required separate child node 'RotorHub'!")
    print(f"[VERIFIED RotorHub] translation={hub_node.get('translation')} rotation={hub_node.get('rotation')}")

    # Render mandatory 1800x1000 studio contact sheet!
    render_contact_sheet(reports)

    # Print JSON summary for easy parsing
    clean_reports = [{k: v for k, v in r.items() if k != "gltf"} for r in reports]
    print("\n=== ASSET_SUMMARY_JSON ===")
    print(json.dumps(clean_reports, indent=2))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
