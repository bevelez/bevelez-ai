#!/usr/bin/env python3
"""
Headless Blender 4.5 LTS Hero Vehicle & Environment Sculpting Pipeline
for REDLINE UNDERGROUND, BLACK ASPHALT: WRECKAGE, and WHITEPINE: POWDER RUN (bevelez-ai).

Sculpts, smooth-shades (Catmull-Clark Sub-D + Weighted Normals + clean UVs),
exports uncompressed binary glTF 2.0 (.glb, Y-up meters, pivot flush at Y=0),
and renders an 1800x1000 Cycles 32spp+OIDN studio contact sheet:

  1. jdm_tuner_coupe.glb         (~14K-20K tris)  Widebody JDM tuner coupe (-Z fwd, Wheel_FL/FR/RL/RR)
  2. muscle_interceptor.glb      (~14K-20K tris)  1969 fastback muscle derby car (-Z fwd, Wheel_FL/FR/RL/RR)
  3. sport_snowmobile.glb        (~10K-15K tris)  Mountain sport snowmobile (-Z fwd, Handlebar_Steer, Ski_L, Ski_R)
  4. alpine_spruce_snow.glb      (~6K-9K tris)    11m organic snow-laden alpine spruce w/ 280+ UV bough cards
  5. street_overpass_pillar.glb  (~4K-6K tris)    Beveled highway viaduct T-pier w/ bearings & downspout
  6. shipping_container.glb      (~3.5K-5K tris)  40ft ISO corrugated steel container w/ doors & locking bars

Coordinate convention (Blender Z-up -> glTF Y-up with export_yup=True):
  Blender +X -> glTF +X (Vehicle Right)
  Blender -X -> glTF -X (Vehicle Left)
  Blender +Y -> glTF -Z (Vehicle Forward! Standard Three.js -Z forward)
  Blender -Y -> glTF +Z (Vehicle Rear)
  Blender +Z -> glTF +Y (Up, flush at Y=0)

Run headless:
  /Users/brandonvelez/Applications/Blender.app/Contents/MacOS/Blender \
      --background --python tools/blender-pipeline/build_vehicles_assets.py \
      -- [--only jdm,muscle,sled,spruce,pier,container] [--no-render] [--render-only] [--samples 32]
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
OUT_MODELS_DIR = os.path.join(REPO_ROOT, "assets", "vehicles-v2", "models")
SHEET_PATH = (
    "/Users/brandonvelez/.gemini/antigravity/brain/"
    "daf184d4-7358-487f-a84f-b5ac49e6d1dd/screenshots_blender/vehicles_sheet_1.png"
)

os.makedirs(OUT_MODELS_DIR, exist_ok=True)
os.makedirs(os.path.dirname(SHEET_PATH), exist_ok=True)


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
    """Join a list of mesh objects into a single clean mesh object with unified material slots."""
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


def ensure_box_uvs_on_object(obj, scale=0.35, preserve_existing=True):
    """Ensure every loop has clean continuous triplanar UVs without overwriting explicit [0,1] UVs."""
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


def smooth_step(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3.0 - 2.0 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def clamp(v, lo, hi):
    return max(lo, min(hi, v))


def compute_parallel_frames(points, initial_up=None):
    """Bishop parallel-transport frames along a 3D polyline."""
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
        up = (Vector(initial_up) - tangents[0] * Vector(initial_up).dot(tangents[0])).normalized()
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
    """Loft a 2D cross-section profile along parallel-transport frames."""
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
        return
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


def add_lathe(bm, profile_rz, segs=24, axis="X", center=(0, 0, 0), mat_idx=0, smooth=True, close_profile=False):
    """
    Lathe a 2D profile [(r, h), ...] around local axis ('X', 'Y', or 'Z').
    For wheels: axis='X', r=radial distance in YZ plane, h=offset along X axle!
    """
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


def add_quad_grid(bm, grid, mat_idx=0, smooth=True, crease_layer=None, crease_rows=None, crease_cols=None):
    """
    Create quads from a 2D list of bmesh verts: grid[row][col].
    Optional crease_rows={row_idx: val}, crease_cols={col_idx: val}.
    """
    uv_layer = bm.loops.layers.uv.verify()
    nrows = len(grid)
    ncols = len(grid[0])
    faces = []
    for r in range(nrows - 1):
        for c in range(ncols - 1):
            v00 = grid[r][c]
            v01 = grid[r][c + 1]
            v11 = grid[r + 1][c + 1]
            v10 = grid[r + 1][c]
            if len({v00, v01, v11, v10}) < 3:
                continue
            try:
                f = bm.faces.new((v00, v01, v11, v10))
            except ValueError:
                continue
            f.material_index = mat_idx
            f.smooth = smooth
            u0, u1 = c / max(1, ncols - 1), (c + 1) / max(1, ncols - 1)
            vv0, vv1 = r / max(1, nrows - 1), (r + 1) / max(1, nrows - 1)
            for l, uv in zip(f.loops, ((u0, vv0), (u1, vv0), (u1, vv1), (u0, vv1))):
                l[uv_layer].uv = uv
            faces.append(f)

    if crease_layer is not None:
        if crease_rows:
            for r_idx, c_val in crease_rows.items():
                if 0 <= r_idx < nrows:
                    for c in range(ncols - 1):
                        e = bm.edges.get((grid[r_idx][c], grid[r_idx][c + 1]))
                        if e is not None:
                            e[crease_layer] = max(e[crease_layer], c_val)
        if crease_cols:
            for c_idx, c_val in crease_cols.items():
                if 0 <= c_idx < ncols:
                    for r in range(nrows - 1):
                        e = bm.edges.get((grid[r][c_idx], grid[r + 1][c_idx]))
                        if e is not None:
                            e[crease_layer] = max(e[crease_layer], c_val)
    return faces


def finalize_subd_mesh(
    name,
    bm,
    materials,
    mirror_x=True,
    subsurf_levels=2,
    angle_sharp_deg=54.0,
    apply_wn=True,
    remove_doubles=0.0008,
):
    """Recalculate normals, create mesh, apply Mirror + Catmull-Clark Subsurf + Weighted Normals."""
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

    # Clean post-subsurf sharp crease & UVs
    bm2 = bmesh.new()
    bm2.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces)
    mark_sharp_by_angle(bm2, angle_deg=angle_sharp_deg)
    bm2.to_mesh(obj.data)
    bm2.free()

    ensure_box_uvs_on_object(obj, scale=0.45, preserve_existing=True)
    if apply_wn:
        apply_weighted_normals(obj, keep_sharp=True, weight=50)
    return obj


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
    """Parse GLB JSON + binary header to verify exact Y-up bounds, tri counts, nodes, UVs, and materials."""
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
            q = nd.get("rotation", [0, 0, 0, 1])  # glTF xyzw -> Blender wxyz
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
        "gltf": gltf,
    }


# ==============================================================================
# SHARED AUTOMOTIVE SUB-D BODYWORK ENGINE (JDM COUPE & MUSCLE INTERCEPTOR)
# ==============================================================================
def build_automotive_wheel(
    name,
    side_sign,
    radius,
    width,
    style,
    mat_tire,
    mat_rim,
    mat_rotor,
):
    """
    Build a high-detail studio automotive wheel centered at local (0, 0, 0),
    rotating around local X axis!
      side_sign = -1 for Left (-X), +1 for Right (+X)
      style = 'te37_jdm' (6 concave sculpted spokes + stepped deep lip + slotted rotor)
              or 'mag_muscle' (5 deep-dish American Racing Torq-Thrust spokes + center spinner)
    Materials: [mat_tire, mat_rim, mat_rotor]
    """
    bm = bmesh.new()
    hw = width * 0.5
    rim_r = radius * (0.67 if style == "te37_jdm" else 0.58)
    s = side_sign  # outward face is along +s * X

    # 1. Profiled Radial Tire with Rounded Shoulders & Subtle Tread Grooves (mat 0)
    # Profile (r, x) in local wheel coordinates where x = s * offset (outward is +s)
    r_bead = rim_r * 0.96
    r_mid = lerp(rim_r, radius, 0.52)
    r_sh = radius * 0.965
    r_tr = radius
    r_gr = radius - 0.008  # tread groove depth!

    tire_prof = [
        (r_bead, -s * hw * 0.84),
        (r_mid, -s * hw * 1.00),
        (r_sh, -s * hw * 0.94),
        (r_tr, -s * hw * 0.78),
        (r_tr, -s * hw * 0.44),
        (r_gr, -s * hw * 0.39),
        (r_gr, -s * hw * 0.30),
        (r_tr, -s * hw * 0.25),
        (r_tr, s * hw * 0.25),
        (r_gr, s * hw * 0.30),
        (r_gr, s * hw * 0.39),
        (r_tr, s * hw * 0.44),
        (r_tr, s * hw * 0.78),
        (r_sh, s * hw * 0.94),
        (r_mid, s * hw * 1.00),
        (r_bead, s * hw * 0.84),
    ]
    if s < 0:
        tire_prof = list(reversed(tire_prof))
    add_lathe(bm, tire_prof, segs=24, axis="X", mat_idx=0, smooth=True, close_profile=False)

    # 2. Deep-Dish Stepped Alloy Rim Barrel & Lip (mat 1)
    lip_x = s * hw * 0.88
    step_x = s * hw * 0.50
    inner_x = -s * hw * 0.78
    barrel_r = rim_r * 0.87
    rim_prof = [
        (rim_r * 0.98, inner_x),
        (barrel_r, inner_x),
        (barrel_r, step_x),
        (rim_r * 0.92, s * hw * 0.68),
        (rim_r * 0.99, lip_x),
        (rim_r * 1.02, lip_x - s * 0.012),
        (rim_r * 0.95, s * hw * 0.80),
        (rim_r * 0.89, step_x),
        (barrel_r * 0.94, inner_x + s * 0.02),
    ]
    if s < 0:
        rim_prof = list(reversed(rim_prof))
    add_lathe(bm, rim_prof, segs=24, axis="X", mat_idx=1, smooth=True, close_profile=False)

    # 3. Concave Sculpted Multi-Spoke Star + Central Hub & Lug Nuts (mat 1)
    hub_r = rim_r * 0.28
    hub_x_out = s * (hw * 0.34 if style == "te37_jdm" else hw * 0.50)
    hub_x_in = -s * hw * 0.16
    hub_prof = [
        (0.001, hub_x_in),
        (hub_r * 1.15, hub_x_in),
        (hub_r * 1.05, hub_x_out - s * 0.025),
        (hub_r * 0.62, hub_x_out + s * (0.012 if style == "te37_jdm" else 0.038)),
        (0.001, hub_x_out + s * (0.016 if style == "te37_jdm" else 0.048)),
    ]
    if s < 0:
        hub_prof = list(reversed(hub_prof))
    add_lathe(bm, hub_prof, segs=16, axis="X", mat_idx=1, smooth=True, close_profile=False)

    if style == "te37_jdm":
        # 6 concave wide forged TE37 racing spokes + 6 slim accent splits
        n_spokes = 6
        for k in range(n_spokes):
            ang = 2.0 * math.pi * k / n_spokes
            # Concave sweep from deep hub outward to stepped rim lip!
            pts = []
            for t_i in range(4):
                t = t_i / 3.0
                rr = lerp(hub_r * 0.85, rim_r * 0.91, t)
                # Concave dish curve!
                xx = lerp(hub_x_out - s * 0.01, s * hw * 0.64, t ** 1.35)
                pts.append(Vector((xx, rr * math.cos(ang), rr * math.sin(ang))))
            frames = compute_parallel_frames(pts, initial_up=Vector((s, 0, 0)))

            def spoke_prof(u):
                w = lerp(0.030, 0.022, u)
                d = lerp(0.018, 0.012, u)
                return [(-w, -d * 0.6), (w, -d * 0.6), (w * 0.82, d), (-w * 0.82, d)]

            add_loft_tube(bm, frames, spoke_prof, mat_idx=1, cap_start=True, cap_end=True, smooth_ring=True)
    else:
        # 5 muscular American Torq-Thrust D-section curved mag spokes
        n_spokes = 5
        for k in range(n_spokes):
            ang = 2.0 * math.pi * k / n_spokes
            pts = []
            for t_i in range(4):
                t = t_i / 3.0
                rr = lerp(hub_r * 0.82, rim_r * 0.90, t)
                # Classic slight outward arch then tucked into deep-dish rim
                xx = lerp(hub_x_out - s * 0.015, s * hw * 0.42, t) + s * 0.022 * math.sin(t * math.pi)
                pts.append(Vector((xx, rr * math.cos(ang), rr * math.sin(ang))))
            frames = compute_parallel_frames(pts, initial_up=Vector((s, 0, 0)))

            def mag_prof(u):
                w = lerp(0.036, 0.024, u)
                d = lerp(0.020, 0.014, u)
                return [
                    (-w, -d * 0.55),
                    (w, -d * 0.55),
                    (w * 0.85, d * 0.65),
                    (0.0, d * 1.15),
                    (-w * 0.85, d * 0.65),
                ]

            add_loft_tube(bm, frames, mag_prof, mat_idx=1, cap_start=True, cap_end=True, smooth_ring=True)

    # 5 Lug Nuts recessed cleanly around center cap (mat 1)
    lug_r = hub_r * 0.68
    for k in range(5):
        a = 2.0 * math.pi * k / 5.0 + 0.3
        p0 = Vector((hub_x_out - s * 0.012, lug_r * math.cos(a), lug_r * math.sin(a)))
        p1 = Vector((hub_x_out + s * 0.014, lug_r * math.cos(a), lug_r * math.sin(a)))
        add_cylinder_strut(bm, p0, p1, 0.010, 0.009, segs=6, mat_idx=1)

    # 4. Ventilated Slotted Steel Brake Rotor Disc (mat 2)
    rotor_r = rim_r * 0.77
    rotor_x = s * hw * 0.08
    rotor_prof = [
        (hub_r * 0.95, rotor_x - s * 0.016),
        (rotor_r, rotor_x - s * 0.016),
        (rotor_r, rotor_x + s * 0.016),
        (hub_r * 0.95, rotor_x + s * 0.016),
    ]
    if s < 0:
        rotor_prof = list(reversed(rotor_prof))
    add_lathe(bm, rotor_prof, segs=22, axis="X", mat_idx=2, smooth=True, close_profile=True)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mark_sharp_by_angle(bm, angle_deg=44.0)
    obj = create_mesh_object(name, bm, [mat_tire, mat_rim, mat_rotor])
    ensure_box_uvs_on_object(obj, scale=1.5, preserve_existing=True)
    apply_weighted_normals(obj, keep_sharp=True, weight=50)
    return obj


def add_brake_caliper(bm, wheel_center, side_sign, rotor_r, front=True, mat_idx=0):
    """
    Sculpted 6-piston Brembo-style red brake caliper hugging the brake rotor perimeter.
    Mounted on the car body knuckle so it stays cleanly stationary while the wheel spins!
    """
    cx, cy, cz = wheel_center
    s = side_sign
    # Position caliper toward the center of the car (rear of front rotor, front of rear rotor!)
    ang_mid = math.pi if front else 0.0  # -Y (rear) on front wheel, +Y (front) on rear wheel
    arc_pts = []
    for k in range(5):
        a = ang_mid + lerp(-0.52, 0.52, k / 4.0)
        rr = rotor_r * 0.92
        arc_pts.append(Vector((cx + s * 0.02, cy + rr * math.cos(a), cz + rr * math.sin(a))))
    frames = compute_parallel_frames(arc_pts, initial_up=Vector((s, 0, 0)))

    def cal_prof(u):
        taper = 1.0 - 0.18 * (2.0 * u - 1.0) ** 2
        w = 0.044 * taper  # thickness straddling rotor along X
        h = 0.038 * taper  # radial thickness
        return [
            (-w, -h),
            (w, -h),
            (w * 0.92, h * 0.85),
            (w * 0.55, h * 1.05),
            (-w * 0.55, h * 1.05),
            (-w * 0.92, h * 0.85),
        ]

    add_loft_tube(bm, frames, cal_prof, mat_idx=mat_idx, cap_start=True, cap_end=True, smooth_ring=True)


def add_cabin_interior(bm, cfg, mat_interior, mat_cage):
    """
    Visible dark racing cabin interior seen through curved tinted car_glass:
    dashboard cowl, steering wheel on column, 2 bolstered bucket seats, center console,
    and 6-point tubular metallic rollcage!
    """
    z_floor = cfg["z_rocker"] + 0.06
    y_dash = cfg["y_windshield_bot"] - 0.12
    y_seat = cfg["y_seat"]
    y_rear_bulk = cfg["y_rear_glass_bot"] + 0.15
    w_cab = cfg["x_roof"] * 0.94

    # Floor pan & center transmission tunnel
    add_beveled_box(
        bm,
        (0.0, 0.5 * (y_dash + y_rear_bulk), z_floor),
        (w_cab * 1.9, abs(y_dash - y_rear_bulk) + 0.35, 0.05),
        bevel_w=0.01,
        mat_idx=mat_interior,
    )
    add_beveled_box(
        bm,
        (0.0, 0.5 * (y_dash + y_rear_bulk), z_floor + 0.14),
        (0.24, abs(y_dash - y_rear_bulk) + 0.1, 0.22),
        bevel_w=0.03,
        mat_idx=mat_interior,
    )

    # Sculpted Dashboard Cowl + Gauge Binnacle
    z_dash = cfg["z_belt_mid"] - 0.04
    add_beveled_box(
        bm,
        (0.0, y_dash, z_dash),
        (w_cab * 1.96, 0.36, 0.18),
        bevel_w=0.04,
        mat_idx=mat_interior,
    )
    # Driver side gauge hood (RHD for JDM, LHD for Muscle!)
    drv_x = 0.36 if cfg.get("rhd", False) else -0.36
    add_beveled_box(
        bm,
        (drv_x, y_dash - 0.02, z_dash + 0.10),
        (0.36, 0.24, 0.10),
        bevel_w=0.03,
        mat_idx=mat_interior,
    )

    # Steering column + circular sports steering wheel
    sw_center = Vector((drv_x, y_dash - 0.24, z_dash + 0.05))
    add_cylinder_strut(
        bm,
        Vector((drv_x, y_dash + 0.04, z_dash - 0.02)),
        sw_center,
        0.028,
        0.024,
        segs=8,
        mat_idx=mat_interior,
    )
    # Steering rim torus
    r_sw = 0.155
    sw_pts = []
    tilt = math.radians(22.0)
    for k in range(15):
        a = 2.0 * math.pi * k / 14.0
        lx = r_sw * math.cos(a)
        lz = r_sw * math.sin(a)
        ly = -lz * math.sin(tilt)
        sw_pts.append(sw_center + Vector((lx, ly, lz * math.cos(tilt))))
    add_tube_curve(bm, sw_pts, 0.016, segs=6, mat_idx=mat_interior, cap_start=False, cap_end=False)

    # 2 Bolstered Racing Bucket Seats (Driver + Passenger)
    for sx in (-0.36, 0.36):
        # Seat cushion
        add_beveled_box(
            bm,
            (sx, y_seat + 0.08, z_floor + 0.14),
            (0.46, 0.48, 0.11),
            bevel_w=0.035,
            mat_idx=mat_interior,
            rot_euler=(math.radians(8.0), 0, 0),
        )
        # Recline backrest
        add_beveled_box(
            bm,
            (sx, y_seat - 0.16, z_floor + 0.48),
            (0.44, 0.11, 0.62),
            bevel_w=0.04,
            mat_idx=mat_interior,
            rot_euler=(math.radians(-18.0), 0, 0),
        )
        # Integrated racing headrest + shoulder bolsters
        add_beveled_box(
            bm,
            (sx, y_seat - 0.25, z_floor + 0.80),
            (0.24, 0.10, 0.18),
            bevel_w=0.035,
            mat_idx=mat_interior,
            rot_euler=(math.radians(-10.0), 0, 0),
        )
        for bs in (-1, 1):
            add_beveled_box(
                bm,
                (sx + bs * 0.22, y_seat - 0.11, z_floor + 0.44),
                (0.08, 0.18, 0.50),
                bevel_w=0.025,
                mat_idx=mat_interior,
                rot_euler=(math.radians(-18.0), 0, math.radians(-bs * 14.0)),
            )

    # Tubular Rollcage (Main Hoop + Diagonal X-Bar + Rear Stays + Roof Halo!)
    z_roof_in = cfg["z_roof_peak"] - 0.085
    y_hoop = y_seat - 0.34
    hx = cfg["x_roof"] * 0.86
    hb = w_cab * 0.96
    r_cage = 0.021

    # Main B-pillar hoop
    hoop_pts = [
        Vector((-hb, y_hoop, z_floor + 0.04)),
        Vector((-hb * 0.96, y_hoop, z_floor + 0.48)),
        Vector((-hx, y_hoop, z_roof_in - 0.04)),
        Vector((-hx * 0.72, y_hoop, z_roof_in)),
        Vector((hx * 0.72, y_hoop, z_roof_in)),
        Vector((hx, y_hoop, z_roof_in - 0.04)),
        Vector((hb * 0.96, y_hoop, z_floor + 0.48)),
        Vector((hb, y_hoop, z_floor + 0.04)),
    ]
    add_tube_curve(bm, hoop_pts, r_cage, segs=8, mat_idx=mat_cage)

    # Diagonal harness crossbar + X-brace
    add_cylinder_strut(
        bm,
        Vector((-hb * 0.92, y_hoop, z_floor + 0.46)),
        Vector((hb * 0.92, y_hoop, z_floor + 0.46)),
        r_cage * 0.85,
        segs=7,
        mat_idx=mat_cage,
    )
    add_cylinder_strut(
        bm,
        Vector((-hx * 0.82, y_hoop, z_roof_in - 0.03)),
        Vector((hb * 0.88, y_hoop, z_floor + 0.12)),
        r_cage * 0.85,
        segs=7,
        mat_idx=mat_cage,
    )
    # Rear strut downstays visible through fastback rear glass!
    for sx in (-1, 1):
        add_cylinder_strut(
            bm,
            Vector((sx * hx * 0.85, y_hoop, z_roof_in - 0.03)),
            Vector((sx * hx * 0.92, y_rear_bulk - 0.15, z_floor + 0.34)),
            r_cage * 0.88,
            segs=7,
            mat_idx=mat_cage,
        )
        # Forward roof bar down A-pillar
        add_cylinder_strut(
            bm,
            Vector((sx * hx * 0.92, y_hoop, z_roof_in - 0.04)),
            Vector((sx * hx * 0.88, cfg["y_windshield_top"] - 0.05, z_roof_in - 0.06)),
            r_cage * 0.82,
            segs=7,
            mat_idx=mat_cage,
        )


def build_subd_car_shell(cfg, mat_paint, mat_dark, mat_glass, mat_carbon_or_trim):
    """
    TRUE STUDIO AUTOMOTIVE CATMULL-CLARK SUB-D CAR BODY SCULPTOR!

    Constructs a silky-smooth, 100% all-quad half-car control cage (+X half,
    mirrored across X=0 + Catmull-Clark Subsurf Level 2) with:
      - Real semicircular radial wheel-arch edge loops integrated seamlessly
        into the body flanks (ZERO boxy cutouts, ZERO boolean artifacts!)
      - Muscular widebody blister fender flares & tucked dark inner wheelhouse lips
      - Plan-view nose/tail taper, coke-bottle door waist, shoulder crease, rocker undercut
      - Sculpted compound-curved hood with power lines & recessed cowl
      - Sculpted arched greenhouse roof, curved A/B/C pillars, and recessed curved glass!
      - Deeply recessed front intercooler/grille mouth & rear taillight cove!

    Returns: (body_obj, glass_obj)
    """
    bm = bmesh.new()
    crease = bm.edges.layers.float.new("crease_edge")

    L_front = cfg["y_front"]
    L_rear = cfg["y_rear"]
    y_fa = cfg["y_front_axle"]
    y_ra = cfg["y_rear_axle"]
    z_wf = cfg["z_wheel_f"]
    z_wr = cfg["z_wheel_r"]
    r_af = cfg["r_arch_f"]
    r_ar = cfg["r_arch_r"]
    box_f = cfg["arch_box_f"]  # half-width of arch quad block in Y
    box_r = cfg["arch_box_r"]

    # Helper functions evaluating smooth continuous styling surfaces
    z_rocker_fn = cfg["z_rocker_fn"]
    z_belt_fn = cfg["z_belt_fn"]
    x_side_fn = cfg["x_side_fn"]
    z_deck_center_fn = cfg["z_deck_center_fn"]

    # 5 vertical fraction weights along the flank (r=0 rocker -> r=4 beltline)
    row_uz = [0.00, 0.22, 0.52, 0.80, 1.00]

    def flank_pt(y, r_idx, x_extra=0.0, y_extra=0.0, z_extra=0.0):
        zr = z_rocker_fn(y)
        zb = z_belt_fn(y)
        uz = row_uz[r_idx]
        z = lerp(zr, zb, uz) + z_extra
        x = x_side_fn(y, uz) + x_extra
        return Vector((x, y + y_extra, z))

    # ------------------------------------------------------------------
    # 1. BUILD FLANK ZONES WITH EXACT SHARED VERTICAL BOUNDARY COLUMNS
    # ------------------------------------------------------------------
    # Rear bumper wrap stations (from tail corner -> rear arch rear edge)
    # And Front fender wrap stations (from front arch front edge -> nose corner)
    y_rb_back = y_ra - box_r
    y_rb_front = y_ra + box_r
    y_fb_back = y_fa - box_f
    y_fb_front = y_fa + box_f

    # Helper to build a radial wheel arch block (15 boundary verts, 4 concentric rings inward!)
    # Returns:
    #   col_rear[0..4]  (bottom to top at y_arch - box)
    #   top_row[0..6]   (rear to front along beltline, top_row[0]=col_rear[4], top_row[6]=col_front[4])
    #   col_front[0..4] (bottom to top at y_arch + box)
    def build_arch_block(y_axle, z_w, r_arch, half_box, flare_out, is_rear):
        # 15 boundary points (idx 0..4 rear col up, 4..10 top row forward, 10..14 front col down)
        y0 = y_axle - half_box
        y1 = y_axle + half_box
        outer_pts = []
        # 0..4 rear vertical edge (bottom -> top)
        for r in range(5):
            outer_pts.append(flank_pt(y0, r))
        # 5..9 top intermediate points along beltline above arch
        for k in range(1, 6):
            yy = lerp(y0, y1, k / 6.0)
            p = flank_pt(yy, 4)
            # Subtle muscular haunch rise over rear wheel arch
            if is_rear:
                p.z += cfg.get("rear_haunch_lift", 0.018) * math.sin(math.pi * k / 6.0)
                p.x += flare_out * 0.45 * math.sin(math.pi * k / 6.0)
            else:
                p.x += flare_out * 0.30 * math.sin(math.pi * k / 6.0)
            outer_pts.append(p)
        # 10..14 front vertical edge (top -> bottom)
        for r in range(4, -1, -1):
            outer_pts.append(flank_pt(y1, r))

        # Exact matching radial angles around the arch (15 points from rear rocker over top to front rocker!)
        zr_back = z_rocker_fn(y0)
        zr_front = z_rocker_fn(y1)
        ang_start = math.pi + math.asin(clamp((z_w - zr_back) / r_arch, -0.7, 0.72))
        ang_end = -math.asin(clamp((z_w - zr_front) / r_arch, -0.7, 0.72))

        # Smooth non-uniform angle schedule aligned to box corners at idx 4 and idx 10
        ang_top_rear = math.radians(130.0)
        ang_top_front = math.radians(50.0)
        thetas = []
        for i in range(15):
            if i <= 4:
                thetas.append(lerp(ang_start, ang_top_rear, i / 4.0))
            elif i <= 10:
                thetas.append(lerp(ang_top_rear, ang_top_front, (i - 4) / 6.0))
            else:
                thetas.append(lerp(ang_top_front, ang_end, (i - 10) / 4.0))

        # Build 5 concentric rings (ring 0 = outer box, ring 1 = flare shoulder,
        # ring 2 = flare crest lip, ring 3 = rolled arch edge, ring 4 = deep dark inner wheel well!)
        ring_verts = [[] for _ in range(5)]
        for i in range(15):
            th = thetas[i]
            ct, st = math.cos(th), math.sin(th)
            # Arch contour point in (y, z)
            ay = y_axle + r_arch * ct
            az = max(z_rocker_fn(ay) + 0.005, z_w + r_arch * st)
            # Normalized height fraction at this arch point
            zr_loc = z_rocker_fn(ay)
            zb_loc = z_belt_fn(ay)
            uz_loc = clamp((az - zr_loc) / max(0.1, zb_loc - zr_loc), 0.0, 1.0)
            x_surf = x_side_fn(ay, uz_loc)

            # Flare bulge is strongest around upper arch (sin > 0) and blends smoothly into rocker!
            top_w = smooth_step((st + 0.38) / 1.38)
            f_bulge = flare_out * (0.35 + 0.65 * top_w)

            # Ring 0: outer boundary frame
            p0 = outer_pts[i]
            # Ring 1: sculpted widebody blister blend halfway between outer frame & arch lip
            r_mid = r_arch + 0.088
            my = lerp(p0.y, y_axle + r_mid * ct, 0.62)
            mz = lerp(p0.z, max(z_rocker_fn(my) + 0.01, z_w + r_mid * st), 0.62)
            mx = max(p0.x, x_surf + f_bulge * 0.92)
            # Ring 2: crisp rolled fender flare lip crest
            r_lip = r_arch + 0.024
            ly = y_axle + r_lip * ct
            lz = max(z_rocker_fn(ly) + 0.004, z_w + r_lip * st)
            lx = x_surf + f_bulge
            # Ring 3: arch cutout rolled inner edge
            p3 = Vector((lx - 0.032, ay, az))
            # Ring 4: deep inner dark wheelhouse flange
            r_in = r_arch + 0.015
            iy = y_axle + r_in * ct
            iz = max(z_rocker_fn(iy) + 0.01, z_w + r_in * st)
            p4 = Vector((lx - 0.25, iy, iz))

            for r_k, pt in enumerate((p0, Vector((mx, my, mz)), Vector((lx, ly, lz)), p3, p4)):
                ring_verts[r_k].append(bm.verts.new(pt))

        # Stitch concentric quad rings
        for r_k in range(4):
            mat_i = mat_dark if r_k == 3 else mat_paint
            for i in range(14):
                v00 = ring_verts[r_k][i]
                v01 = ring_verts[r_k][i + 1]
                v11 = ring_verts[r_k + 1][i + 1]
                v10 = ring_verts[r_k + 1][i]
                f = bm.faces.new((v00, v01, v11, v10))
                f.material_index = mat_i
                f.smooth = True

        # Crisp automotive crease on the fender arch lip (ring 2 & ring 3)!
        for i in range(14):
            e_lip = bm.edges.get((ring_verts[2][i], ring_verts[2][i + 1]))
            if e_lip:
                e_lip[crease] = 0.45
            e_in = bm.edges.get((ring_verts[3][i], ring_verts[3][i + 1]))
            if e_in:
                e_in[crease] = 0.58

        # Close the back of the dark inner wheelhouse tub (fan/grid to inner wall at x = lx - 0.34)
        tub_center = bm.verts.new(Vector((x_side_fn(y_axle, 0.45) - 0.36, y_axle, z_w + 0.06)))
        for i in range(14):
            try:
                f = bm.faces.new((ring_verts[4][i], ring_verts[4][i + 1], tub_center))
                f.material_index = mat_dark
                f.smooth = True
            except ValueError:
                pass

        col_rear = [ring_verts[0][r] for r in range(5)]
        top_row = [ring_verts[0][i] for i in range(4, 11)]
        col_front = [ring_verts[0][14 - r] for r in range(5)]
        return col_rear, top_row, col_front

    ra_rear, ra_top, ra_front = build_arch_block(
        y_ra, z_wr, r_ar, box_r, cfg["flare_rear"], is_rear=True
    )
    fa_rear, fa_top, fa_front = build_arch_block(
        y_fa, z_wf, r_af, box_f, cfg["flare_front"], is_rear=False
    )

    # ------------------------------------------------------------------
    # 2. SCULPTED DOOR FLANK (Connecting Rear Arch Front -> Front Arch Rear)
    # ------------------------------------------------------------------
    n_door_cols = 5
    door_cols = [ra_front]
    for ci in range(1, n_door_cols):
        t = ci / n_door_cols
        yy = lerp(y_rb_front, y_fb_back, t)
        col = []
        for r in range(5):
            p = flank_pt(yy, r)
            # Subtle sporty door scallop / undercut along lower-mid door
            if r == 1:
                p.x -= cfg.get("door_scallop", 0.022) * math.sin(math.pi * t)
            elif r == 3:
                p.x += cfg.get("shoulder_ridge", 0.015) * math.sin(math.pi * t)
            col.append(bm.verts.new(p))
        door_cols.append(col)
    door_cols.append(fa_rear)

    # Transpose to grid[row][col] for add_quad_grid
    door_grid = [[door_cols[c][r] for c in range(len(door_cols))] for r in range(5)]
    add_quad_grid(
        bm,
        door_grid,
        mat_idx=mat_paint,
        smooth=True,
        crease_layer=crease,
        crease_rows={0: 0.45, 3: 0.42},  # crisp rocker lip & automotive shoulder line!
    )

    # ------------------------------------------------------------------
    # 3. FRONT FENDER & CURVED NOSE WRAP (Front Arch Front -> Centerline X=0!)
    # ------------------------------------------------------------------
    # Columns wrap smoothly around the front corner into the front bumper & grille!
    # 6 columns: col0=fa_front, col1=front fender tip, col2=corner wrap,
    # col3=outer headlight/grille edge, col4=mid grille, col5=X=0 centerline!
    front_cols = [fa_front]
    front_t_side = [0.48, 0.88]
    for ts in front_t_side:
        yy = lerp(y_fb_front, L_front - 0.14, ts)
        col = []
        for r in range(5):
            p = flank_pt(yy, r)
            front_cols.append if False else None
            col.append(bm.verts.new(p))
        front_cols.append(col)

    # Front nose wrap columns (wrapping from corner across to X=0!)
    # x_corner is at the end of front fender
    nose_fracs = [0.82, 0.48, 0.0]
    for nf in nose_fracs:
        col = []
        # Plan-view curved nose bow (center juts forward ~0.12m ahead of corners!)
        bow = (1.0 - nf * nf) * cfg.get("nose_bow", 0.11)
        yy_base = L_front - 0.12 + bow
        for r in range(5):
            uz = row_uz[r]
            zr = z_rocker_fn(yy_base)
            zb = z_belt_fn(yy_base)
            z = lerp(zr, zb, uz)
            x_max = x_side_fn(yy_base, uz)
            x = x_max * nf
            # Sculpted aerodynamic nose profile: lower chin slightly tucked, mid bumper bold, hood nose raked back
            y_prof = yy_base
            if r == 0:
                y_prof -= 0.04
            elif r == 1:
                y_prof += 0.03
            elif r == 2:
                y_prof += 0.015
            elif r == 3:
                y_prof -= 0.025
            elif r == 4:
                y_prof -= 0.085
            # Deep recessed central front intercooler/grille mouth on inner columns (nf <= 0.48, r in 1..2)!
            if cfg.get("recessed_front_grille", True) and nf <= 0.50 and r in (1, 2):
                y_prof -= cfg.get("grille_depth", 0.095) * (1.0 - nf * 0.45)
            # Subtle recessed headlight pocket on outer upper nose (nf == 0.82, r == 3)
            if nf > 0.70 and r == 3:
                y_prof -= 0.045
            col.append(bm.verts.new(Vector((x, y_prof, z))))
        front_cols.append(col)

    front_grid = [[front_cols[c][r] for c in range(len(front_cols))] for r in range(5)]
    f_front_faces = add_quad_grid(
        bm,
        front_grid,
        mat_idx=mat_paint,
        smooth=True,
        crease_layer=crease,
        crease_rows={0: 0.50, 4: 0.35},
    )
    # Mark inner recessed grille faces dark!
    for f in f_front_faces:
        cent = f.calc_center_median()
        if cent.x < x_side_fn(L_front - 0.1, 0.3) * 0.54 and cent.z < z_belt_fn(L_front - 0.1) * 0.72 and cent.z > z_rocker_fn(L_front) + 0.05:
            f.material_index = mat_dark

    # ------------------------------------------------------------------
    # 4. REAR QUARTER & CURVED TAIL WRAP (Centerline X=0 -> Rear Arch Rear!)
    # ------------------------------------------------------------------
    rear_cols = []
    tail_fracs = [0.0, 0.46, 0.84]
    for tf in tail_fracs:
        col = []
        bow = (1.0 - tf * tf) * cfg.get("tail_bow", 0.08)
        yy_base = L_rear + 0.10 - bow
        for r in range(5):
            uz = row_uz[r]
            zr = z_rocker_fn(yy_base)
            zb = z_belt_fn(yy_base)
            z = lerp(zr, zb, uz)
            x_max = x_side_fn(yy_base, uz)
            x = x_max * tf
            y_prof = yy_base
            if r == 0:
                y_prof += 0.06  # tucked rear diffuser valence
            elif r == 1:
                y_prof -= 0.015
            elif r == 2:
                y_prof += 0.01
            elif r == 3:
                # Deep recessed rear taillight cove!
                y_prof += cfg.get("tail_recess", 0.065)
            elif r == 4:
                y_prof += 0.045 - cfg.get("ducktail_kick", 0.0)
                z += cfg.get("ducktail_lift", 0.0) * (1.0 - 0.35 * tf * tf)
            col.append(bm.verts.new(Vector((x, y_prof, z))))
        rear_cols.append(col)

    for ts in (0.16, 0.58):
        yy = lerp(L_rear + 0.14, y_rb_back, ts)
        col = []
        for r in range(5):
            p = flank_pt(yy, r)
            col.append(bm.verts.new(p))
        rear_cols.append(col)
    rear_cols.append(ra_rear)

    rear_grid = [[rear_cols[c][r] for c in range(len(rear_cols))] for r in range(5)]
    f_rear_faces = add_quad_grid(
        bm,
        rear_grid,
        mat_idx=mat_paint,
        smooth=True,
        crease_layer=crease,
        crease_rows={0: 0.50, 3: 0.45, 4: 0.55},
    )
    # Mark recessed rear taillight panel dark!
    for f in f_rear_faces:
        cent = f.calc_center_median()
        if cent.y < L_rear + 0.24 and cent.x < x_side_fn(L_rear + 0.1, 0.7) * 0.86:
            if cent.z > z_belt_fn(L_rear) * 0.62 and cent.z < z_belt_fn(L_rear) * 0.96:
                f.material_index = mat_dark

    # ------------------------------------------------------------------
    # 5. UNIFIED BELTLINE CHAIN -> HOOD, TRUNK DECK & FENDER TOP SHOULDERS
    # ------------------------------------------------------------------
    # Collect the full beltline vertices from rear corner to front corner (all at r=4!)
    # rear_cols[2] is rear corner (tf=0.84), rear_cols[3..4] rear quarter,
    # ra_top[0..6], door_cols[1..4][4], fa_top[0..6], front_cols[1..2][4], front_cols[3] (nf=0.82)
    belt_side = (
        [rear_cols[2][4], rear_cols[3][4], rear_cols[4][4]]
        + list(ra_top)
        + [door_cols[c][4] for c in range(1, len(door_cols) - 1)]
        + list(fa_top)
        + [front_cols[1][4], front_cols[2][4], front_cols[3][4]]
    )

    # Extract longitudinal top deck spanning from tail centerline -> nose centerline
    # For each station along belt_side, create 3 inner transverse strips:
    #   strip 0 = belt_side (outer fender crest)
    #   strip 1 = inner fender / hood edge / cabin sill (x * 0.76)
    #   strip 2 = mid hood / cabin floor / trunk (x * 0.40)
    #   strip 3 = centerline (x = 0.0)
    y_ws_bot = cfg["y_windshield_bot"]
    y_rg_bot = cfg["y_rear_glass_bot"]

    # Build front hood + rear trunk deck seamlessly bridged to belt_side!
    # First, create the shoulder-shelf ring (strip 1) all along the car!
    deck_rows = [belt_side, [], [], []]
    for bv in belt_side:
        yy = bv.co.y
        x_out = bv.co.x
        z_out = bv.co.z
        z_cen = z_deck_center_fn(yy)

        # Inside the greenhouse zone (between y_rg_bot and y_ws_bot), strip 1 is the
        # sculpted door sill / window base ledge; strips 2-3 drop down cleanly as cabin sill!
        in_cabin = (y_rg_bot + 0.14) < yy < (y_ws_bot - 0.14)
        if in_cabin:
            p1 = Vector((x_out - 0.075, yy, z_out + 0.025))
            p2 = Vector((x_out - 0.14, yy, z_out - 0.02))
            p3 = Vector((0.0, yy, cfg["z_rocker"] + 0.06))
        else:
            # Compound-curved hood / trunk crown!
            # Subtle power-bulge ridge on hood (yy > y_ws_bot)
            bulge = 0.0
            if yy >= y_ws_bot - 0.14:
                ht = clamp((yy - y_ws_bot) / max(0.2, L_front - y_ws_bot), 0.0, 1.0)
                bulge = cfg.get("hood_bulge", 0.032) * math.sin(ht * math.pi)
            elif yy <= y_rg_bot + 0.14:
                rt = clamp((y_rg_bot - yy) / max(0.2, y_rg_bot - L_rear), 0.0, 1.0)
                bulge = cfg.get("ducktail_lift", 0.0) * (rt ** 2.2)

            p1 = Vector((x_out * 0.74, yy, lerp(z_out, z_cen, 0.48) + 0.012))
            p2 = Vector((x_out * 0.38, yy, lerp(z_out, z_cen, 0.85) + bulge * 0.85))
            p3 = Vector((0.0, yy, z_cen + bulge))

        deck_rows[1].append(bm.verts.new(p1))
        deck_rows[2].append(bm.verts.new(p2))
        deck_rows[3].append(bm.verts.new(p3))

    # Stitch deck quads outside cabin; inside cabin only stitch outer sill shelf (row 0 -> row 1)
    # so the greenhouse sits cleanly open over the visible interior!
    for c in range(len(belt_side) - 1):
        y_mid = 0.5 * (belt_side[c].co.y + belt_side[c + 1].co.y)
        in_cabin = (y_rg_bot + 0.14) < y_mid < (y_ws_bot - 0.14)
        max_r = 1 if in_cabin else 3
        for r in range(max_r):
            v00 = deck_rows[r][c]
            v01 = deck_rows[r][c + 1]
            v11 = deck_rows[r + 1][c + 1]
            v10 = deck_rows[r + 1][c]
            try:
                f = bm.faces.new((v00, v01, v11, v10))
                f.material_index = mat_paint
                f.smooth = True
            except ValueError:
                pass
            # Hood shutline crease along strip 1 on hood & trunk
            if r == 0 and not in_cabin:
                e = bm.edges.get((v10, v11))
                if e:
                    e[crease] = 0.36

    # Bridge nose top (front_cols[3..5][4]) to hood front edge (deck_rows[0..3][-1])!
    # front_cols[3][4] IS belt_side[-1] == deck_rows[0][-1]!
    nose_top_inner = [front_cols[3][4], front_cols[4][4], front_cols[5][4]]
    hood_front_edge = [deck_rows[0][-1], deck_rows[1][-1], deck_rows[2][-1], deck_rows[3][-1]]
    for a0, a1, b1, b0 in (
        (nose_top_inner[0], nose_top_inner[1], hood_front_edge[2], hood_front_edge[1]),
        (nose_top_inner[1], nose_top_inner[2], hood_front_edge[3], hood_front_edge[2]),
    ):
        try:
            f = bm.faces.new((a0, a1, b1, b0))
            f.material_index = mat_paint
            f.smooth = True
        except ValueError:
            pass
    # Small closing corner tri/quad at outer nose corner
    try:
        f = bm.faces.new((nose_top_inner[0], hood_front_edge[1], hood_front_edge[0]))
        f.material_index = mat_paint
        f.smooth = True
    except ValueError:
        pass

    # Bridge tail top (rear_cols[0..2][4]) to trunk rear edge (deck_rows[0..3][0])!
    # rear_cols[2][4] IS belt_side[0] == deck_rows[0][0]!
    tail_top_inner = [rear_cols[2][4], rear_cols[1][4], rear_cols[0][4]]
    trunk_rear_edge = [deck_rows[0][0], deck_rows[1][0], deck_rows[2][0], deck_rows[3][0]]
    for a0, a1, b1, b0 in (
        (trunk_rear_edge[1], trunk_rear_edge[2], tail_top_inner[1], tail_top_inner[0]),
        (trunk_rear_edge[2], trunk_rear_edge[3], tail_top_inner[2], tail_top_inner[1]),
    ):
        try:
            f = bm.faces.new((a0, a1, b1, b0))
            f.material_index = mat_paint
            f.smooth = True
        except ValueError:
            pass
    try:
        f = bm.faces.new((trunk_rear_edge[0], trunk_rear_edge[1], tail_top_inner[0]))
        f.material_index = mat_paint
        f.smooth = True
    except ValueError:
        pass

    # ------------------------------------------------------------------
    # 6. CLOSED UNDERBODY FLOORPAN (connects r=0 rocker edge to X=0)
    # ------------------------------------------------------------------
    rocker_chain = (
        [rear_cols[0][0], rear_cols[1][0], rear_cols[2][0], rear_cols[3][0], rear_cols[4][0], ra_rear[0]]
        + [ra_front[0]]
        + [door_cols[c][0] for c in range(1, len(door_cols) - 1)]
        + [fa_rear[0], fa_front[0], front_cols[1][0], front_cols[2][0], front_cols[3][0], front_cols[4][0], front_cols[5][0]]
    )
    floor_center = [bm.verts.new(Vector((0.0, v.co.y, v.co.z + 0.02))) for v in rocker_chain]
    for i in range(len(rocker_chain) - 1):
        try:
            f = bm.faces.new((rocker_chain[i + 1], rocker_chain[i], floor_center[i], floor_center[i + 1]))
            f.material_index = mat_dark
            f.smooth = False
        except ValueError:
            pass

    # ------------------------------------------------------------------
    # 7. SCULPTED GREENHOUSE (ROOF + A/B/C PILLARS + FASTBACK SAIL PANELS)
    # ------------------------------------------------------------------
    # Built as a dedicated clean Sub-D upper frame with TRUE OPEN WINDOW CUTOUTS
    # seated snugly onto the beltline sill!
    bm_gh = bmesh.new()
    cr_gh = bm_gh.edges.layers.float.new("crease_edge")

    y_wt = cfg["y_windshield_top"]
    y_rt = cfg["y_roof_rear"]
    z_roof = cfg["z_roof_peak"]
    x_roof = cfg["x_roof"]
    fastback = cfg.get("fastback_sail", False)

    # 7A. Curved Roof Panel (spanning y_rt .. y_wt, X from 0 .. x_roof, crowned both ways!)
    n_ry = 6
    n_rx = 4
    roof_grid = []
    for iy in range(n_ry):
        ty = iy / (n_ry - 1)
        yy = lerp(y_rt, y_wt, ty)
        # Longitudinal roof arch crown (graceful dome peak slightly forward of mid-roof!)
        arch_y = math.sin(ty * math.pi) * 0.042
        # Slight roof width taper toward windshield header & rear
        xw = x_roof * (1.0 - 0.06 * (2.0 * ty - 1.0) ** 2)
        row = []
        for ix in range(n_rx):
            tx = ix / (n_rx - 1)
            xx = xw * tx
            # Transverse crown (gentle double-bubble / curved sports car roof!)
            crown_x = (1.0 - tx * tx) * 0.048
            zz = z_roof - 0.035 + arch_y + crown_x
            row.append(bm_gh.verts.new(Vector((xx, yy, zz))))
        roof_grid.append(row)

    add_quad_grid(
        bm_gh,
        roof_grid,
        mat_idx=mat_paint,
        smooth=True,
        crease_layer=cr_gh,
        crease_cols={n_rx - 1: 0.42},
        crease_rows={0: 0.35, n_ry - 1: 0.35},
    )

    # Give roof slight downward thickness along side header rail + windshield header
    # A-Pillar: sweeps smoothly from roof front-outer corner down to cowl outer sill!
    z_ws_b = z_belt_fn(y_ws_bot) - 0.01
    x_ws_b = x_side_fn(y_ws_bot, 1.0) - 0.04
    a_pts = []
    for k in range(6):
        t = k / 5.0
        yy = lerp(y_wt, y_ws_bot, t)
        # Smoothly bowed outward & slightly arched along windshield curvature!
        xx = lerp(roof_grid[-1][-1].co.x, x_ws_b, t ** 0.85) + 0.018 * math.sin(t * math.pi)
        zz = lerp(roof_grid[-1][-1].co.z, z_ws_b, t) + 0.025 * math.sin(t * math.pi)
        a_pts.append(Vector((xx, yy, zz)))
    a_frames = compute_parallel_frames(a_pts, initial_up=Vector((1, 0, 0)))

    def apillar_prof(u):
        w = lerp(0.036, 0.046, u)
        d = lerp(0.026, 0.034, u)
        return [(-d, -w), (d, -w), (d * 0.85, w), (-d * 0.85, w)]

    add_loft_tube(bm_gh, a_frames, apillar_prof, mat_idx=mat_paint, cap_start=True, cap_end=True)

    # Roof side cant-rail (smooth molded arch above side window connecting A-pillar to C-pillar!)
    rail_pts = [roof_grid[iy][-1].co + Vector((0.008, 0.0, -0.012)) for iy in range(n_ry)]
    rail_frames = compute_parallel_frames(rail_pts, initial_up=Vector((1, 0, 0)))
    add_loft_tube(
        bm_gh,
        rail_frames,
        lambda u: [(-0.024, -0.028), (0.024, -0.028), (0.020, 0.028), (-0.020, 0.028)],
        mat_idx=mat_paint,
        cap_start=True,
        cap_end=True,
    )

    # Slim Dark B-Pillar (vertical separator inside side window recess)
    y_bp = lerp(y_rt, y_wt, 0.44)
    z_bp_bot = z_belt_fn(y_bp) - 0.02
    x_bp_bot = x_side_fn(y_bp, 1.0) - 0.065
    z_bp_top = z_roof - 0.01
    b_pts = [
        Vector((x_bp_bot, y_bp, z_bp_bot)),
        Vector((lerp(x_bp_bot, x_roof - 0.01, 0.55), y_bp + 0.02, lerp(z_bp_bot, z_bp_top, 0.52))),
        Vector((x_roof - 0.015, y_bp + 0.04, z_bp_top)),
    ]
    b_frames = compute_parallel_frames(b_pts, initial_up=Vector((1, 0, 0)))
    add_loft_tube(
        bm_gh,
        b_frames,
        lambda u: [(-0.018, -0.036), (0.018, -0.036), (0.018, 0.036), (-0.018, 0.036)],
        mat_idx=mat_dark,
        cap_start=True,
        cap_end=True,
    )

    # Sculpted C-Pillar / Fastback Buttress Sail Panel (sweeping down from rear roof to rear haunch!)
    z_rg_b = z_belt_fn(y_rg_bot) - 0.01
    x_rg_b = x_side_fn(y_rg_bot, 1.0) - 0.045
    c_grid = []
    n_cs = 6
    for k in range(n_cs):
        t = k / (n_cs - 1)
        yy = lerp(y_rt, y_rg_bot, t)
        # Fastback has graceful curved sweep all the way toward tail; JDM coupe has wider sleek C-pillar!
        arch = (0.035 if fastback else 0.028) * math.sin(t * math.pi)
        zz = lerp(roof_grid[0][-1].co.z, z_rg_b, t ** (0.92 if fastback else 1.05)) + arch
        xo = lerp(roof_grid[0][-1].co.x, x_rg_b, t ** 0.82) + 0.015 * math.sin(t * math.pi)
        # Sail panel width along Y/X
        sail_w = lerp(0.11, 0.24 if fastback else 0.19, t)
        # 4 cross-section points giving solid sculpted C-pillar buttress thickness!
        p_in_top = Vector((xo - sail_w * 0.58, yy + sail_w * 0.22, zz + 0.016))
        p_out_top = Vector((xo, yy, zz))
        p_out_bot = Vector((xo + 0.012, yy - sail_w * 0.72, zz - 0.042))
        p_in_bot = Vector((xo - sail_w * 0.55, yy - sail_w * 0.45, zz - 0.048))
        c_grid.append([bm_gh.verts.new(p) for p in (p_in_top, p_out_top, p_out_bot, p_in_bot)])

    # Close C-pillar sail loops into solid 3D sculpted buttress
    for k in range(n_cs - 1):
        for s_i in range(4):
            s_n = (s_i + 1) % 4
            f = bm_gh.faces.new((c_grid[k][s_i], c_grid[k][s_n], c_grid[k + 1][s_n], c_grid[k + 1][s_i]))
            f.material_index = mat_paint
            f.smooth = True
    # Crisp crease along outer C-pillar edge
    for k in range(n_cs - 1):
        e = bm_gh.edges.get((c_grid[k][1], c_grid[k + 1][1]))
        if e:
            e[cr_gh] = 0.48

    # Windshield top header trim & rear glass top header trim
    for row_idx, y_off in ((0, -0.018), (n_ry - 1, 0.018)):
        hdr_pts = [roof_grid[row_idx][ix].co + Vector((0, y_off, -0.015)) for ix in range(n_rx)]
        h_frames = compute_parallel_frames(hdr_pts, initial_up=Vector((0, 0, 1)))
        add_loft_tube(
            bm_gh,
            h_frames,
            lambda u: [(-0.022, -0.018), (0.022, -0.018), (0.022, 0.018), (-0.022, 0.018)],
            mat_idx=mat_dark,
            cap_start=False,
            cap_end=True,
        )

    # ------------------------------------------------------------------
    # 8. CURVED FLUSH-RECESSED AUTOMOTIVE GLASS (Windshield + Side + Rear)
    # ------------------------------------------------------------------
    bm_gl = bmesh.new()

    # 8A. Curved Raked Windshield (recessed 1.5cm cleanly inside A-pillars & roof header!)
    ws_grid = []
    for iv in range(6):
        tv = iv / 5.0  # 0 = bottom cowl, 1 = top roof header
        yy_c = lerp(y_ws_bot + 0.04, y_wt + 0.02, tv)
        zz_c = lerp(z_deck_center_fn(y_ws_bot) - 0.02, z_roof - 0.02, tv) + 0.028 * math.sin(tv * math.pi)
        xw = lerp(x_ws_b - 0.02, x_roof - 0.025, tv ** 1.1)
        row = []
        for ix in range(5):
            tx = ix / 4.0
            xx = xw * tx
            # Authentic wraparound windshield curve (center juts smoothly forward!)
            y_wrap = yy_c - (tx * tx) * 0.095
            z_wrap = zz_c - (tx * tx) * 0.028
            row.append(bm_gl.verts.new(Vector((xx, y_wrap, z_wrap))))
        ws_grid.append(row)
    add_quad_grid(bm_gl, ws_grid, mat_idx=0, smooth=True)

    # 8B. Curved Raked Rear Fastback Glass (recessed between C-pillar sails!)
    rg_grid = []
    for iv in range(6):
        tv = iv / 5.0  # 0 = bottom trunk edge, 1 = top roof rear
        yy_c = lerp(y_rg_bot - 0.02, y_rt - 0.01, tv)
        zz_c = lerp(z_deck_center_fn(y_rg_bot) - 0.025, z_roof - 0.028, tv ** (0.94 if fastback else 1.0)) + 0.022 * math.sin(tv * math.pi)
        xw = lerp(x_rg_b - 0.14, x_roof - 0.06, tv)
        row = []
        for ix in range(5):
            tx = ix / 4.0
            xx = xw * tx
            y_wrap = yy_c + (tx * tx) * 0.065
            z_wrap = zz_c - (tx * tx) * 0.022
            row.append(bm_gl.verts.new(Vector((xx, y_wrap, z_wrap))))
        rg_grid.append(row)
    add_quad_grid(bm_gl, rg_grid, mat_idx=0, smooth=True)

    # 8C. Curved Tumblehome Side Window Glass (flush inside A/B/C pillars!)
    sg_grid = []
    for iv in range(4):
        tv = iv / 3.0  # 0 = door beltline sill, 1 = roof cant rail
        row = []
        # Bottom runs from y_rg_bot + 0.24 to y_ws_bot - 0.02; top runs from y_rt + 0.04 to y_wt - 0.02
        y_lo = lerp(y_rg_bot + (0.28 if fastback else 0.16), y_rt + 0.02, tv)
        y_hi = lerp(y_ws_bot - 0.03, y_wt - 0.01, tv)
        for ic in range(6):
            tc = ic / 5.0
            yy = lerp(y_lo, y_hi, tc)
            z_bot = z_belt_fn(yy) - 0.025
            z_top = z_roof - 0.022 + 0.032 * math.sin(tc * math.pi)
            zz = lerp(z_bot, z_top, tv)
            x_bot = x_side_fn(yy, 1.0) - 0.065
            x_top = x_roof - 0.028
            # Smooth outward automotive window barrel curvature!
            xx = lerp(x_bot, x_top, tv ** 1.15) + 0.024 * math.sin(tv * math.pi)
            row.append(bm_gl.verts.new(Vector((xx, yy, zz))))
        sg_grid.append(row)
    add_quad_grid(bm_gl, sg_grid, mat_idx=0, smooth=True)

    # Finalize Sub-D body shell, Sub-D greenhouse, and Sub-D curved glass!
    mats_body = [None] * (max(mat_paint, mat_dark, mat_carbon_or_trim) + 1)
    # Caller supplies full material list; pass placeholders and remap via caller
    return bm, bm_gh, bm_gl


# ==============================================================================
# ASSET 1: JDM STREET TUNER COUPE - jdm_tuner_coupe.glb (~14K-20K tris)
# ==============================================================================
def build_jdm_tuner_coupe():
    """
    Smooth Catmull-Clark Sub-D Widebody JDM Street Tuner Coupe (Skyline R34 / RX-7 FD / Supra A80):
      - Dimensions: ~4.55m long x 1.90m wide x 1.28m tall, Y=0 flush, forward = glTF -Z (Blender +Y)
      - Separate child wheel nodes: Wheel_FL, Wheel_FR, Wheel_RL, Wheel_RR pivoted at exact wheel centers!
      - Sculpted compound-curve vented hood, widebody fender flares w/ real recessed wheel wells,
        recessed dual-projector clear-lens headlights, front-mount intercooler + carbon splitter + canards,
        aero side skirts, side mirrors, dark interior w/ bucket seats & rollcage, carbon pedestal GT wing,
        quad glowing JDM afterburner taillights, rear diffuser + twin angled titanium exhausts,
        and 6-spoke TE37 wheels w/ slotted rotors & stationary red Brembo calipers!
    Materials:
      car_paint, car_carbon, car_glass, car_interior, car_trim_dark,
      wheel_rim, tire_rubber, brake_caliper, headlight_glow, taillight_glow, exhaust_metal
    """
    # All 11 required materials with exact names
    mat_paint = get_or_create_material(
        "car_paint",
        base_color=(0.045, 0.22, 0.62, 1.0),  # Iconic Bayside Blue metallic!
        metallic=0.72,
        roughness=0.18,
        coat_weight=1.0,
        coat_roughness=0.05,
    )
    mat_carbon = get_or_create_material(
        "car_carbon",
        base_color=(0.055, 0.058, 0.064, 1.0),
        metallic=0.18,
        roughness=0.28,
        coat_weight=0.7,
        coat_roughness=0.12,
    )
    mat_glass = get_or_create_material(
        "car_glass",
        base_color=(0.025, 0.032, 0.045, 1.0),
        metallic=0.12,
        roughness=0.04,
        coat_weight=1.0,
        coat_roughness=0.02,
        alpha=0.62,
    )
    mat_interior = get_or_create_material(
        "car_interior",
        base_color=(0.048, 0.050, 0.056, 1.0),
        metallic=0.04,
        roughness=0.78,
    )
    mat_trim = get_or_create_material(
        "car_trim_dark",
        base_color=(0.042, 0.044, 0.048, 1.0),
        metallic=0.25,
        roughness=0.45,
    )
    mat_rim = get_or_create_material(
        "wheel_rim",
        base_color=(0.74, 0.63, 0.42, 1.0),  # Forged bronze-gold TE37!
        metallic=0.92,
        roughness=0.22,
    )
    mat_tire = get_or_create_material(
        "tire_rubber",
        base_color=(0.045, 0.046, 0.050, 1.0),
        metallic=0.0,
        roughness=0.84,
    )
    mat_caliper = get_or_create_material(
        "brake_caliper",
        base_color=(0.78, 0.055, 0.045, 1.0),  # Vivid Brembo red!
        metallic=0.35,
        roughness=0.26,
        coat_weight=0.8,
    )
    mat_hl = get_or_create_material(
        "headlight_glow",
        base_color=(0.94, 0.97, 1.0, 1.0),
        roughness=0.08,
        emission_color=(0.82, 0.92, 1.0, 1.0),
        emission_strength=9.0,
    )
    mat_tl = get_or_create_material(
        "taillight_glow",
        base_color=(0.95, 0.06, 0.08, 1.0),
        roughness=0.10,
        emission_color=(1.0, 0.08, 0.10, 1.0),
        emission_strength=8.5,
    )
    mat_exh = get_or_create_material(
        "exhaust_metal",
        base_color=(0.66, 0.68, 0.76, 1.0),  # Titanium blue-silver exhaust!
        metallic=0.96,
        roughness=0.20,
    )

    body_mats = [
        mat_paint,     # 0
        mat_carbon,    # 1
        mat_glass,     # 2
        mat_interior,  # 3
        mat_trim,      # 4
        mat_caliper,   # 5
        mat_hl,        # 6
        mat_tl,        # 7
        mat_exh,       # 8
    ]

    # Exact JDM Coupe styling profile (~4.55m long x 1.90m wide x 1.28m tall)
    y_front = 2.25
    y_rear = -2.25
    y_fa = 1.35
    y_ra = -1.33
    wheel_r = 0.338
    wheel_w = 0.270
    wheel_x_f = 0.785
    wheel_x_r = 0.805

    def z_rocker_fn(y):
        # Slight aggressive forward rake (low nose chin 0.155m -> rear 0.195m)
        t = clamp((y - y_rear) / (y_front - y_rear), 0.0, 1.0)
        return lerp(0.195, 0.155, t)

    def z_belt_fn(y):
        # Sleek low sports car nose (0.64m) rising smoothly over front fender (0.76m),
        # taut waist (0.83m), muscular rear haunch (0.89m), tapering slightly to tail (0.86m)
        if y >= y_fa:
            t = clamp((y - y_fa) / (y_front - y_fa), 0.0, 1.0)
            return lerp(0.77, 0.62, smooth_step(t) ** 1.15)
        elif y >= y_ra:
            t = clamp((y - y_ra) / (y_fa - y_ra), 0.0, 1.0)
            return lerp(0.89, 0.77, smooth_step(t))
        else:
            t = clamp((y_ra - y) / (y_ra - y_rear), 0.0, 1.0)
            return lerp(0.89, 0.86, smooth_step(t))

    def z_deck_center_fn(y):
        if y >= 0.74:  # Hood
            t = clamp((y - 0.74) / (y_front - 0.74), 0.0, 1.0)
            return lerp(0.82, 0.60, t ** 1.22)
        else:  # Trunk
            t = clamp((-1.32 - y) / (-1.32 - y_rear), 0.0, 1.0)
            return lerp(0.92, 0.88, smooth_step(t))

    def x_side_fn(y, uz):
        # Plan-view sculpted sports car width (coke-bottle waist, muscular rear widebody, tapered nose!)
        if y >= y_fa:
            t = clamp((y - y_fa) / (y_front - y_fa), 0.0, 1.0)
            x_base = lerp(0.885, 0.755, smooth_step(t) ** 1.35)
        elif y >= y_ra:
            t = clamp((y - y_ra) / (y_fa - y_ra), 0.0, 1.0)
            # Subtle coke-bottle taper in door waist between wider rear & front fenders
            x_base = lerp(0.905, 0.885, t) - 0.030 * math.sin(t * math.pi)
        else:
            t = clamp((y_ra - y) / (y_ra - y_rear), 0.0, 1.0)
            x_base = lerp(0.905, 0.810, smooth_step(t) ** 1.25)

        # Cross-section profile (undercut rocker -> full lower belly -> shoulder crease -> tumblehome belt!)
        prof = (
            -0.068 * (1.0 - smooth_step(uz / 0.25))
            + 0.022 * math.sin(uz * math.pi)
            - 0.065 * (smooth_step(max(0.0, (uz - 0.72) / 0.28)) ** 1.2)
        )
        return x_base + prof

    cfg = {
        "y_front": y_front,
        "y_rear": y_rear,
        "y_front_axle": y_fa,
        "y_rear_axle": y_ra,
        "z_wheel_f": wheel_r,
        "z_wheel_r": wheel_r,
        "r_arch_f": 0.378,
        "r_arch_r": 0.384,
        "arch_box_f": 0.48,
        "arch_box_r": 0.49,
        "flare_front": 0.058,
        "flare_rear": 0.078,
        "z_rocker": 0.17,
        "z_belt_mid": 0.83,
        "y_windshield_bot": 0.76,
        "y_windshield_top": 0.14,
        "y_roof_rear": -0.76,
        "y_rear_glass_bot": -1.52,
        "z_roof_peak": 1.275,
        "x_roof": 0.64,
        "y_seat": -0.26,
        "rhd": True,
        "fastback_sail": False,
        "nose_bow": 0.12,
        "tail_bow": 0.08,
        "recessed_front_grille": True,
        "grille_depth": 0.10,
        "tail_recess": 0.068,
        "hood_bulge": 0.028,
        "rear_haunch_lift": 0.020,
        "door_scallop": 0.026,
        "shoulder_ridge": 0.018,
        "z_rocker_fn": z_rocker_fn,
        "z_belt_fn": z_belt_fn,
        "x_side_fn": x_side_fn,
        "z_deck_center_fn": z_deck_center_fn,
    }

    bm_shell, bm_gh, bm_gl = build_subd_car_shell(cfg, mat_paint=0, mat_dark=4, mat_glass=2, mat_carbon_or_trim=1)

    # Apply Catmull-Clark Sub-D Level 1 (28-seg smooth radial arches + Weighted Normals -> ~17-19K tris!)
    obj_shell = finalize_subd_mesh("JDM_Shell", bm_shell, body_mats, mirror_x=True, subsurf_levels=1, angle_sharp_deg=52.0)
    obj_gh = finalize_subd_mesh("JDM_Greenhouse", bm_gh, body_mats, mirror_x=True, subsurf_levels=1, angle_sharp_deg=52.0)
    obj_gl = finalize_subd_mesh("JDM_Glass", bm_gl, [mat_glass], mirror_x=True, subsurf_levels=1, angle_sharp_deg=60.0)

    # ------------------------------------------------------------------
    # HERO JDM DETAILS (Intercooler, Splitter, Canards, Hood Vents,
    # Dual-Projector Headlights, Mirrors, Side Skirts, GT Rear Wing,
    # Quad Afterburner Taillights, Diffuser, Titanium Exhausts, Interior & Calipers!)
    # ------------------------------------------------------------------
    bm_det = bmesh.new()

    # 1. Front-Mount Aluminum Intercooler Core + Dark Grille Mesh Frame (inside recessed mouth!)
    add_beveled_box(bm_det, (0.0, y_front - 0.085, 0.295), (0.84, 0.08, 0.20), bevel_w=0.01, mat_idx=8)  # aluminum core
    for k in range(5):
        zf = lerp(0.215, 0.375, k / 4.0)
        add_beveled_box(bm_det, (0.0, y_front - 0.042, zf), (0.82, 0.012, 0.008), bevel_w=0.002, mat_idx=4)
    # Intercooler end tanks
    for sx in (-1, 1):
        add_beveled_box(bm_det, (sx * 0.45, y_front - 0.085, 0.295), (0.08, 0.09, 0.21), bevel_w=0.018, mat_idx=8)
        # Side brake cooling duct grilles
        add_beveled_box(bm_det, (sx * 0.62, y_front - 0.145, 0.285), (0.20, 0.06, 0.13), bevel_w=0.012, mat_idx=4, rot_euler=(0, 0, sx * math.radians(-20.0)))

    # 2. Razor-Sleek Horizontal Carbon Aero Front Splitter Lip + Support Rods + Canards (mat 1 = car_carbon)
    spl_pts = []
    for k in range(9):
        t = (k / 8.0) * 2.0 - 1.0  # -1 .. +1
        xx = t * 0.84
        yy = y_front - 0.015 - (t * t) * 0.24
        spl_pts.append(Vector((xx, yy, 0.145)))
    spl_frames = compute_parallel_frames(spl_pts, initial_up=Vector((0, 0, 1)))
    # px along fore-aft right normal, py along vertical Z! -> sleek 22mm flat carbon splitter blade!
    add_loft_tube(
        bm_det,
        spl_frames,
        lambda u: [(-0.085, -0.011), (0.075, -0.011), (0.068, 0.011), (-0.085, 0.011)],
        mat_idx=1,
        cap_start=True,
        cap_end=True,
    )
    # Splitter stainless tie rods + aggressive bumper dive-plane canards
    for sx in (-1, 1):
        add_cylinder_strut(bm_det, (sx * 0.30, y_front - 0.01, 0.155), (sx * 0.30, y_front - 0.06, 0.235), 0.005, segs=6, mat_idx=8)
        add_beveled_box(
            bm_det,
            (sx * 0.81, y_front - 0.28, 0.28),
            (0.07, 0.22, 0.012),
            bevel_w=0.004,
            mat_idx=1,
            rot_euler=(math.radians(14.0), math.radians(-sx * 22.0), math.radians(-sx * 18.0)),
        )

    # 3. Sculpted Carbon Side Skirt Aero Blades (mat 1)
    for sx in (-1, 1):
        add_beveled_box(
            bm_det,
            (sx * 0.865, 0.01, 0.155),
            (0.10, 1.70, 0.036),
            bevel_w=0.009,
            mat_idx=1,
        )
        # Rear side-skirt vertical aero winglet ahead of rear wheel
        add_beveled_box(
            bm_det,
            (sx * 0.915, -0.82, 0.21),
            (0.018, 0.15, 0.12),
            bevel_w=0.005,
            mat_idx=1,
        )

    # 4. Sculpted Hood Extraction Louver Vents (sits cleanly proud on curved Bayside Blue hood!)
    for sx in (-1, 1):
        # Twin angled carbon hood heat extractors
        add_beveled_box(
            bm_det,
            (sx * 0.30, 1.44, 0.768),
            (0.24, 0.36, 0.022),
            bevel_w=0.006,
            mat_idx=1,
            rot_euler=(math.radians(-8.2), math.radians(sx * 6.0), math.radians(sx * -8.0)),
        )
        for lv in range(4):
            yl = lerp(1.30, 1.56, lv / 3.0)
            zl = lerp(0.794, 0.752, lv / 3.0)
            add_beveled_box(
                bm_det,
                (sx * 0.30, yl, zl),
                (0.19, 0.046, 0.014),
                bevel_w=0.003,
                mat_idx=4,
                rot_euler=(math.radians(-19.0), math.radians(sx * 5.5), math.radians(sx * -8.0)),
            )

    # 5. Recessed Dual-Projector Clear-Lens Headlights (Skyline/RX-7 fierce gaze!)
    for sx in (-1, 1):
        # Dark recessed headlight housing bucket
        add_beveled_box(
            bm_det,
            (sx * 0.59, y_front - 0.14, 0.545),
            (0.36, 0.14, 0.115),
            bevel_w=0.024,
            mat_idx=4,
            rot_euler=(math.radians(-10.0), math.radians(sx * 6.0), math.radians(-sx * 24.0)),
        )
        # Dual circular HID projector lenses (outer + inner!)
        for dx, dy, rad in ((-0.07, 0.035, 0.042), (0.075, -0.025, 0.036)):
            px = sx * (0.59 + dx)
            py = y_front - 0.095 + dy
            pz = 0.548
            # Chrome shroud ring
            add_cylinder_strut(
                bm_det,
                (px, py - 0.04, pz),
                (px, py + 0.014, pz),
                rad * 1.20,
                rad * 1.12,
                segs=14,
                mat_idx=8,
            )
            # Glowing HID projector core (mat 6 = headlight_glow)
            add_cylinder_strut(
                bm_det,
                (px, py - 0.01, pz),
                (px, py + 0.024, pz),
                rad * 0.86,
                rad * 0.78,
                segs=14,
                mat_idx=6,
            )
        # Sleek angled LED DRL brow accent strip
        add_beveled_box(
            bm_det,
            (sx * 0.59, y_front - 0.082, 0.588),
            (0.34, 0.022, 0.016),
            bevel_w=0.004,
            mat_idx=6,
            rot_euler=(math.radians(-8.0), math.radians(sx * 6.0), math.radians(-sx * 24.0)),
        )
        # Flush contoured clear outer headlight glass cover (mat 2 = car_glass)
        add_beveled_box(
            bm_det,
            (sx * 0.595, y_front - 0.075, 0.552),
            (0.37, 0.028, 0.118),
            bevel_w=0.014,
            mat_idx=2,
            rot_euler=(math.radians(-12.0), math.radians(sx * 6.0), math.radians(-sx * 24.0)),
        )

    # 6. Sculpted Aerodynamic Side Mirrors (tucked cleanly within ~1.95m overall width!)
    for sx in (-1, 1):
        add_cylinder_strut(
            bm_det,
            (sx * 0.81, 0.55, 0.82),
            (sx * 0.90, 0.50, 0.88),
            0.017,
            0.013,
            segs=8,
            mat_idx=4,
        )
        m_pts = [
            Vector((sx * 0.87, 0.52, 0.885)),
            Vector((sx * 0.935, 0.495, 0.892)),
            Vector((sx * 0.985, 0.475, 0.885)),
        ]
        m_frames = compute_parallel_frames(m_pts, initial_up=Vector((0, 0, 1)))
        add_loft_tube(
            bm_det,
            m_frames,
            lambda u: [
                (-0.044 * (1.0 - 0.25 * u), -0.032 * (1.0 - 0.2 * u)),
                (0.052 * (1.0 - 0.25 * u), -0.026 * (1.0 - 0.2 * u)),
                (0.048 * (1.0 - 0.25 * u), 0.032 * (1.0 - 0.2 * u)),
                (-0.040 * (1.0 - 0.25 * u), 0.034 * (1.0 - 0.2 * u)),
            ],
            mat_idx=0,
            cap_start=True,
            cap_end=True,
        )

    # 7. Iconic JDM Quad Glowing Afterburner Taillights + LED Bar (mat 7 = taillight_glow)
    for sx in (-1, 1):
        # Recessed smoked tail backing
        add_beveled_box(
            bm_det,
            (sx * 0.54, y_rear + 0.095, 0.72),
            (0.46, 0.05, 0.135),
            bevel_w=0.012,
            mat_idx=4,
            rot_euler=(0, 0, sx * math.radians(8.0)),
        )
        # Twin glowing Skyline R34 afterburner rings per side!
        for ox, rad in ((0.43, 0.050), (0.62, 0.058)):
            rc = Vector((sx * ox, y_rear + 0.068, 0.722))
            ring_pts = [
                rc + Vector((rad * math.cos(2 * math.pi * k / 16), -0.008, rad * math.sin(2 * math.pi * k / 16)))
                for k in range(17)
            ]
            add_tube_curve(bm_det, ring_pts, 0.013, segs=6, mat_idx=7, cap_start=False, cap_end=False)
            # Dark inner center disc
            add_cylinder_strut(bm_det, rc + Vector((0, 0.01, 0)), rc + Vector((0, -0.006, 0)), rad * 0.65, segs=12, mat_idx=4)

    # Connecting slim crimson LED accent bar + high-mount 3rd brake light
    add_beveled_box(bm_det, (0.0, y_rear + 0.065, 0.785), (1.38, 0.020, 0.018), bevel_w=0.004, mat_idx=7)
    add_beveled_box(bm_det, (0.0, -1.32, 0.945), (0.42, 0.028, 0.016), bevel_w=0.004, mat_idx=7)

    # 8. Carbon Pedestal GT Rear Wing (Cambered Airfoil + Contoured Endplates + Twin Swan-Neck Uprights!)
    wing_y = y_rear + 0.22
    wing_z = 1.155
    wing_span = 1.66
    # Cambered airfoil wing blade lofted along X with gentle 3D sweep/camber!
    w_pts = []
    for k in range(9):
        t = (k / 8.0) * 2.0 - 1.0  # -1 .. +1
        xx = t * (wing_span * 0.5)
        yy = wing_y - 0.04 * (t * t)
        zz = wing_z + 0.018 * (1.0 - t * t)
        w_pts.append(Vector((xx, yy, zz)))
    w_frames = compute_parallel_frames(w_pts, initial_up=Vector((0, 0, 1)))

    def airfoil_prof(u):
        # Inverted downforce NACA cambered airfoil (right along Y, up along Z)
        chord = 0.26
        pts = [
            (0.13, 0.016),    # leading edge
            (0.06, 0.022),
            (-0.04, 0.018),
            (-0.14, 0.036),   # upturned Gurney trailing edge!
            (-0.14, 0.026),
            (-0.05, -0.010),  # cambered suction underside
            (0.05, -0.016),
            (0.12, -0.002),
        ]
        return [(p[0] * (chord / 0.27), p[1]) for p in pts]

    add_loft_tube(bm_det, w_frames, airfoil_prof, mat_idx=1, cap_start=True, cap_end=True, smooth_ring=True)

    # Contoured GT Wing Endplates + Twin Swept Mounting Uprights
    for sx in (-1, 1):
        # Angled racing endplate
        add_beveled_box(
            bm_det,
            (sx * (wing_span * 0.5 + 0.008), wing_y - 0.04, wing_z + 0.005),
            (0.014, 0.34, 0.165),
            bevel_w=0.005,
            mat_idx=1,
            rot_euler=(math.radians(8.0), math.radians(sx * 4.0), 0),
        )
        # Swept-back aluminum/carbon pedestal upright strut + trunk footplate
        up_pts = [
            Vector((sx * 0.44, wing_y + 0.10, 0.87)),
            Vector((sx * 0.44, wing_y + 0.05, 1.00)),
            Vector((sx * 0.44, wing_y + 0.03, wing_z + 0.015)),
        ]
        u_frames = compute_parallel_frames(up_pts, initial_up=Vector((1, 0, 0)))
        add_loft_tube(
            bm_det,
            u_frames,
            lambda u: [(-0.055, -0.010), (0.055, -0.010), (0.045, 0.010), (-0.045, 0.010)],
            mat_idx=4,
            cap_start=True,
            cap_end=True,
        )
        add_beveled_box(bm_det, (sx * 0.44, wing_y + 0.10, 0.885), (0.055, 0.16, 0.018), bevel_w=0.004, mat_idx=1)

    # 9. Aggressive Carbon Rear Diffuser w/ 4 Vertical Aero Strakes + Twin Angled Titanium Exhausts!
    add_beveled_box(
        bm_det,
        (0.0, y_rear + 0.12, 0.225),
        (1.42, 0.24, 0.135),
        bevel_w=0.015,
        mat_idx=1,
        rot_euler=(math.radians(14.0), 0, 0),
    )
    for fx in (-0.42, -0.15, 0.15, 0.42):
        add_beveled_box(
            bm_det,
            (fx, y_rear + 0.09, 0.205),
            (0.018, 0.26, 0.115),
            bevel_w=0.004,
            mat_idx=1,
            rot_euler=(math.radians(12.0), 0, 0),
        )
    # Twin angled hollow titanium exhaust canisters & tips (mat 8 = exhaust_metal)
    for sx in (-1, 1):
        p_in = Vector((sx * 0.52, y_rear + 0.28, 0.220))
        p_out = Vector((sx * 0.59, y_rear - 0.035, 0.236))
        # Outer metallic barrel + inner dark bore for authentic hollow thick-walled exhaust tip!
        add_cylinder_strut(bm_det, p_in, p_out, 0.056, 0.054, segs=16, mat_idx=8, cap_start=True, cap_end=False)
        add_cylinder_strut(
            bm_det,
            p_in + Vector((0, 0.02, 0)),
            p_out + Vector((0, 0.002, 0)),
            0.046,
            0.046,
            segs=14,
            mat_idx=4,
            cap_start=True,
            cap_end=False,
        )
        # Rolled lip torus at tip
        tip_dir = (p_out - p_in).normalized()
        up_v = Vector((0, 0, 1))
        rt_v = tip_dir.cross(up_v).normalized()
        up_v = rt_v.cross(tip_dir).normalized()
        lip_pts = [
            p_out + (rt_v * math.cos(2 * math.pi * k / 16) + up_v * math.sin(2 * math.pi * k / 16)) * 0.050
            for k in range(17)
        ]
        add_tube_curve(bm_det, lip_pts, 0.0055, segs=6, mat_idx=8, cap_start=False, cap_end=False)

    # 10. Dark Cabin Interior w/ Bucket Seats & Rollcage + 4 Stationary Red Brake Calipers
    add_cabin_interior(bm_det, cfg, mat_interior=3, mat_cage=4)

    wheel_specs = [
        ("Wheel_FL", -1, (-wheel_x_f, y_fa, wheel_r), True),
        ("Wheel_FR",  1, ( wheel_x_f, y_fa, wheel_r), True),
        ("Wheel_RL", -1, (-wheel_x_r, y_ra, wheel_r), False),
        ("Wheel_RR",  1, ( wheel_x_r, y_ra, wheel_r), False),
    ]
    rotor_r = wheel_r * 0.67 * 0.77
    for _, s_sign, wpos, is_front in wheel_specs:
        add_brake_caliper(bm_det, wpos, s_sign, rotor_r, front=is_front, mat_idx=5)

    bmesh.ops.recalc_face_normals(bm_det, faces=bm_det.faces)
    mark_sharp_by_angle(bm_det, angle_deg=44.0)
    obj_det = create_mesh_object("JDM_Details", bm_det, body_mats)
    ensure_box_uvs_on_object(obj_det, scale=0.65, preserve_existing=True)
    apply_weighted_normals(obj_det, keep_sharp=True, weight=50)

    # Join all non-wheel body parts into clean root node `JDM_Body`
    body_obj = join_objects([obj_shell, obj_gh, obj_gl, obj_det], "JDM_Body")

    # Build 4 separate child wheel nodes pivoted cleanly at each wheel center!
    wheel_objs = []
    for wname, s_sign, wpos, _ in wheel_specs:
        w_obj = build_automotive_wheel(
            wname,
            side_sign=s_sign,
            radius=wheel_r,
            width=wheel_w,
            style="te37_jdm",
            mat_tire=mat_tire,
            mat_rim=mat_rim,
            mat_rotor=mat_exh,
        )
        w_obj.location = Vector(wpos)
        w_obj.parent = body_obj
        wheel_objs.append(w_obj)

    return [body_obj] + wheel_objs


# ==============================================================================
# ASSET 2: 1969 MUSCLE FASTBACK INTERCEPTOR - muscle_interceptor.glb (~14K-20K tris)
# ==============================================================================
def build_muscle_interceptor():
    """
    Smooth Catmull-Clark Sub-D 1969 American Fastback Muscle Derby Car (Bullitt Mustang / Charger):
      - Dimensions: ~4.80m long x 1.94m wide x 1.32m tall, Y=0 flush, forward = glTF -Z (Blender +Y)
      - Separate child wheel nodes: Wheel_FL, Wheel_FR, Wheel_RL, Wheel_RR pivoted at exact wheel centers!
      - Long sculpted power-bulge hood w/ protruding chrome supercharger blower scoop,
        classic fastback roofline w/ 6 angled rear window louvers, Coke-bottle rear hip kick-up,
        quad recessed round headlights in dark recessed grille, chrome front/rear bumpers,
        heavy tubular steel front push-bar / bull-bar, flared wheel arches, deep-dish 5-spoke mag wheels
        w/ visible red brake calipers, side-exit dual chrome exhausts, rear ducktail spoiler,
        triple-bar crimson taillights, and interior bucket seats + tubular rollcage!
    Materials:
      car_paint, car_steel_ram, car_chrome, car_glass, car_interior,
      wheel_rim, tire_rubber, brake_caliper, headlight_glow, taillight_glow
    """
    # Exact 10 required materials
    mat_paint = get_or_create_material(
        "car_paint",
        base_color=(0.042, 0.145, 0.088, 1.0),  # Iconic Bullitt Highland Green metallic!
        metallic=0.68,
        roughness=0.22,
        coat_weight=1.0,
        coat_roughness=0.07,
    )
    mat_steel_ram = get_or_create_material(
        "car_steel_ram",
        base_color=(0.14, 0.145, 0.155, 1.0),  # Heavy weathered matte-gunmetal ram steel!
        metallic=0.86,
        roughness=0.44,
    )
    mat_chrome = get_or_create_material(
        "car_chrome",
        base_color=(0.86, 0.88, 0.90, 1.0),
        metallic=0.98,
        roughness=0.10,
    )
    mat_glass = get_or_create_material(
        "car_glass",
        base_color=(0.028, 0.036, 0.042, 1.0),
        metallic=0.10,
        roughness=0.05,
        coat_weight=1.0,
        coat_roughness=0.02,
        alpha=0.62,
    )
    mat_interior = get_or_create_material(
        "car_interior",
        base_color=(0.045, 0.043, 0.042, 1.0),
        metallic=0.05,
        roughness=0.78,
    )
    mat_rim = get_or_create_material(
        "wheel_rim",
        base_color=(0.76, 0.77, 0.79, 1.0),  # Machined silver-chrome Torq-Thrust mag!
        metallic=0.94,
        roughness=0.18,
    )
    mat_tire = get_or_create_material(
        "tire_rubber",
        base_color=(0.042, 0.042, 0.045, 1.0),
        metallic=0.0,
        roughness=0.86,
    )
    mat_caliper = get_or_create_material(
        "brake_caliper",
        base_color=(0.80, 0.055, 0.042, 1.0),
        metallic=0.35,
        roughness=0.26,
        coat_weight=0.8,
    )
    mat_hl = get_or_create_material(
        "headlight_glow",
        base_color=(1.0, 0.92, 0.74, 1.0),  # Classic warm halogen glow!
        roughness=0.10,
        emission_color=(1.0, 0.86, 0.58, 1.0),
        emission_strength=8.5,
    )
    mat_tl = get_or_create_material(
        "taillight_glow",
        base_color=(0.95, 0.06, 0.06, 1.0),
        roughness=0.12,
        emission_color=(1.0, 0.07, 0.07, 1.0),
        emission_strength=8.5,
    )

    body_mats = [
        mat_paint,      # 0
        mat_steel_ram,  # 1
        mat_chrome,     # 2
        mat_glass,      # 3
        mat_interior,   # 4
        mat_caliper,    # 5
        mat_hl,         # 6
        mat_tl,         # 7
    ]

    # Authentic 1969 American Fastback Muscle Car proportions (~4.80m x 1.94m x 1.32m!)
    y_front = 2.25  # plus bull-bar reaches ~2.41 -> exact ~4.80m total length!
    y_rear = -2.31
    y_fa = 1.40
    y_ra = -1.32
    wheel_r_f = 0.352
    wheel_r_r = 0.368  # classic subtle rear muscle rake!
    wheel_w_f = 0.260
    wheel_w_r = 0.295  # meaty rear muscle rubber!
    wheel_x_f = 0.795
    wheel_x_r = 0.810

    def z_rocker_fn(y):
        # Slight aggressive muscle rake: front 0.21m -> rear 0.24m
        t = clamp((y - y_rear) / (y_front - y_rear), 0.0, 1.0)
        return lerp(0.245, 0.205, t)

    def z_belt_fn(y):
        # Classic bold flat-ish long muscle nose (0.81m), low taut door sill (0.85m),
        # dramatic Coke-bottle hip kick-up over rear wheel (0.94m!), tapering to crisp tail (0.90m)
        if y >= y_fa:
            t = clamp((y - y_fa) / (y_front - y_fa), 0.0, 1.0)
            return lerp(0.86, 0.79, smooth_step(t) ** 1.1)
        elif y >= y_ra:
            t = clamp((y - y_ra) / (y_fa - y_ra), 0.0, 1.0)
            # Signature Coke-bottle hip kick-up right ahead of rear arch!
            hip = 0.055 * (1.0 - smooth_step(t / 0.42))
            return lerp(0.88, 0.86, t) + hip
        else:
            t = clamp((y_ra - y) / (y_ra - y_rear), 0.0, 1.0)
            return lerp(0.935, 0.895, smooth_step(t))

    def z_deck_center_fn(y):
        if y >= 0.68:  # Long sculpted muscle hood!
            t = clamp((y - 0.68) / (y_front - 0.68), 0.0, 1.0)
            return lerp(0.90, 0.81, t ** 1.05)
        else:  # Short aggressive fastback tail deck curving into ducktail!
            t = clamp((-1.62 - y) / (-1.62 - y_rear), 0.0, 1.0)
            return lerp(0.93, 0.91, smooth_step(t))

    def x_side_fn(y, uz):
        if y >= y_fa:
            t = clamp((y - y_fa) / (y_front - y_fa), 0.0, 1.0)
            x_base = lerp(0.900, 0.835, smooth_step(t) ** 1.55)  # bold squared-off muscle front corners
        elif y >= y_ra:
            t = clamp((y - y_ra) / (y_fa - y_ra), 0.0, 1.0)
            # Coke-bottle pinch at doors flaring out sharply into wide rear quarters!
            x_base = lerp(0.928, 0.900, t) - 0.040 * math.sin(t * math.pi)
        else:
            t = clamp((y_ra - y) / (y_ra - y_rear), 0.0, 1.0)
            x_base = lerp(0.928, 0.855, smooth_step(t) ** 1.35)

        prof = (
            -0.078 * (1.0 - smooth_step(uz / 0.24))
            + 0.026 * math.sin(uz * math.pi)
            - 0.058 * (smooth_step(max(0.0, (uz - 0.76) / 0.24)) ** 1.15)
        )
        return x_base + prof

    cfg = {
        "y_front": y_front,
        "y_rear": y_rear,
        "y_front_axle": y_fa,
        "y_rear_axle": y_ra,
        "z_wheel_f": wheel_r_f,
        "z_wheel_r": wheel_r_r,
        "r_arch_f": 0.398,
        "r_arch_r": 0.415,
        "arch_box_f": 0.50,
        "arch_box_r": 0.52,
        "flare_front": 0.052,
        "flare_rear": 0.072,
        "z_rocker": 0.22,
        "z_belt_mid": 0.87,
        "y_windshield_bot": 0.68,
        "y_windshield_top": 0.10,
        "y_roof_rear": -0.68,
        "y_rear_glass_bot": -1.96,  # true long sweeping '69 FASTBACK!
        "z_roof_peak": 1.32,
        "x_roof": 0.67,
        "y_seat": -0.26,
        "rhd": False,  # LHD American muscle!
        "fastback_sail": True,
        "nose_bow": 0.09,
        "tail_bow": 0.06,
        "recessed_front_grille": True,
        "grille_depth": 0.115,
        "tail_recess": 0.085,
        "hood_bulge": 0.048,
        "ducktail_lift": 0.068,
        "ducktail_kick": 0.045,
        "rear_haunch_lift": 0.032,
        "door_scallop": 0.028,
        "shoulder_ridge": 0.024,
        "z_rocker_fn": z_rocker_fn,
        "z_belt_fn": z_belt_fn,
        "x_side_fn": x_side_fn,
        "z_deck_center_fn": z_deck_center_fn,
    }

    bm_shell, bm_gh, bm_gl = build_subd_car_shell(cfg, mat_paint=0, mat_dark=4, mat_glass=3, mat_carbon_or_trim=1)

    obj_shell = finalize_subd_mesh("Muscle_Shell", bm_shell, body_mats, mirror_x=True, subsurf_levels=1, angle_sharp_deg=50.0)
    obj_gh = finalize_subd_mesh("Muscle_Greenhouse", bm_gh, body_mats, mirror_x=True, subsurf_levels=1, angle_sharp_deg=50.0)
    obj_gl = finalize_subd_mesh("Muscle_Glass", bm_gl, [mat_glass], mirror_x=True, subsurf_levels=1, angle_sharp_deg=60.0)

    # ------------------------------------------------------------------
    # HERO 1969 MUSCLE DERBY DETAILS
    # ------------------------------------------------------------------
    bm_det = bmesh.new()

    # 1. Sculpted Supercharger V8 Blower Scoop protruding from power-bulge hood!
    # Base manifold collar sitting cleanly through hood center
    add_beveled_box(bm_det, (0.0, 1.38, 0.92), (0.44, 0.62, 0.08), bevel_w=0.018, mat_idx=1)
    # Ribbed aluminum blower casing (mat 2 = chrome)
    add_beveled_box(bm_det, (0.0, 1.38, 0.99), (0.36, 0.46, 0.11), bevel_w=0.022, mat_idx=2)
    # Cooling fins along blower casing
    for fy in (-0.16, -0.08, 0.0, 0.08, 0.16):
        add_beveled_box(bm_det, (0.0, 1.38 + fy, 0.995), (0.39, 0.016, 0.095), bevel_w=0.004, mat_idx=1)
    # Tapered bird-catcher chrome intake scoop on top!
    sc_pts = [Vector((0.0, 1.12, 1.06)), Vector((0.0, 1.38, 1.075)), Vector((0.0, 1.66, 1.085))]
    sc_frames = compute_parallel_frames(sc_pts, initial_up=Vector((0, 0, 1)))

    def scoop_prof(u):
        w = lerp(0.11, 0.195, u ** 0.75)
        h = lerp(0.032, 0.068, u ** 0.8)
        return [(-w, -h * 0.5), (w, -h * 0.5), (w * 0.90, h), (-w * 0.90, h)]

    add_loft_tube(bm_det, sc_frames, scoop_prof, mat_idx=2, cap_start=True, cap_end=False)
    # Dark recessed intake mouth + 3 crimson butterfly throttle valves!
    add_beveled_box(bm_det, (0.0, 1.64, 1.095), (0.34, 0.04, 0.095), bevel_w=0.010, mat_idx=4)
    for bx in (-0.10, 0.0, 0.10):
        add_cylinder_strut(bm_det, (bx, 1.645, 1.095), (bx, 1.672, 1.095), 0.038, 0.038, segs=12, mat_idx=5)

    # 2. Recessed Dark Mesh Muscle Grille + Quad Recessed Round Headlights (Bullitt/Charger!)
    add_beveled_box(bm_det, (0.0, y_front - 0.125, 0.57), (1.56, 0.055, 0.25), bevel_w=0.014, mat_idx=4)
    # Horizontal dark grille slats + chrome perimeter surround bars
    for k in range(5):
        zg = lerp(0.47, 0.67, k / 4.0)
        add_beveled_box(bm_det, (0.0, y_front - 0.09, zg), (1.48, 0.025, 0.012), bevel_w=0.003, mat_idx=1)
    # Chrome upper & lower grille surround trim
    add_beveled_box(bm_det, (0.0, y_front - 0.055, 0.715), (1.58, 0.032, 0.022), bevel_w=0.006, mat_idx=2)
    add_beveled_box(bm_det, (0.0, y_front - 0.055, 0.435), (1.58, 0.032, 0.022), bevel_w=0.006, mat_idx=2)

    # Quad Recessed Round Headlights (2 pairs with chrome bezels & glowing warm halogen lenses!)
    for sx in (-1, 1):
        for hx, hy_off in ((0.51, 0.025), (0.68, -0.005)):
            hc = Vector((sx * hx, y_front - 0.055 + hy_off, 0.585))
            # Outer chrome bezel bucket
            add_cylinder_strut(bm_det, hc + Vector((0, -0.05, 0)), hc + Vector((0, 0.032, 0)), 0.078, 0.074, segs=18, mat_idx=2)
            # Glowing recessed round halogen lamp!
            add_cylinder_strut(bm_det, hc + Vector((0, -0.01, 0)), hc + Vector((0, 0.038, 0)), 0.064, 0.060, segs=18, mat_idx=6)

    # 3. Sculpted Chrome Front & Rear Bumpers (mat 2 = car_chrome)
    fb_pts = [Vector((lerp(-0.88, 0.88, k / 8.0), y_front + 0.045 - 0.14 * ((k / 4.0 - 1.0) ** 2), 0.34)) for k in range(9)]
    fb_frames = compute_parallel_frames(fb_pts, initial_up=Vector((0, 0, 1)))
    add_loft_tube(
        bm_det,
        fb_frames,
        lambda u: [(-0.048, -0.052), (0.055, -0.046), (0.062, 0.046), (-0.048, 0.052)],
        mat_idx=2,
        cap_start=True,
        cap_end=True,
    )
    rb_pts = [Vector((lerp(-0.89, 0.89, k / 8.0), y_rear - 0.035 + 0.11 * ((k / 4.0 - 1.0) ** 2), 0.37)) for k in range(9)]
    rb_frames = compute_parallel_frames(rb_pts, initial_up=Vector((0, 0, 1)))
    add_loft_tube(
        bm_det,
        rb_frames,
        lambda u: [(-0.045, -0.052), (0.055, -0.046), (0.058, 0.046), (-0.045, 0.052)],
        mat_idx=2,
        cap_start=True,
        cap_end=True,
    )

    # 4. Heavy Tubular Steel Front Derby Push-Bar / Bull-Bar (mat 1 = car_steel_ram)
    # Twin thick armored steel push uprights w/ rubberized face & welded gussets
    for sx in (-1, 1):
        add_beveled_box(
            bm_det,
            (sx * 0.42, y_front + 0.105, 0.50),
            (0.062, 0.12, 0.44),
            bevel_w=0.012,
            mat_idx=1,
            rot_euler=(math.radians(8.0), 0, 0),
        )
        # Mounting bracket struts tying uprights back into front frame rails
        add_cylinder_strut(bm_det, (sx * 0.42, y_front + 0.07, 0.30), (sx * 0.42, y_front - 0.20, 0.28), 0.028, segs=8, mat_idx=1)
        add_cylinder_strut(bm_det, (sx * 0.42, y_front + 0.06, 0.65), (sx * 0.42, y_front - 0.12, 0.63), 0.022, segs=8, mat_idx=1)
        # Outer diagonal wrap-around headlight guard cages
        add_cylinder_strut(bm_det, (sx * 0.86, y_front - 0.01, 0.66), (sx * 0.88, y_front - 0.03, 0.42), 0.022, segs=8, mat_idx=1)

    # Upper & Lower Heavy Bent Steel Push-Bar Tubes wrapping across full front fascia!
    for z_bar, r_bar, y_off in ((0.69, 0.028, 0.12), (0.43, 0.026, 0.14), (0.27, 0.024, 0.08)):
        bar_pts = [
            Vector((-0.90, y_front - 0.05 + y_off * 0.3, z_bar - 0.02)),
            Vector((-0.78, y_front + y_off * 0.85, z_bar)),
            Vector((-0.42, y_front + y_off, z_bar)),
            Vector((0.0, y_front + y_off + 0.02, z_bar)),
            Vector((0.42, y_front + y_off, z_bar)),
            Vector((0.78, y_front + y_off * 0.85, z_bar)),
            Vector((0.90, y_front - 0.05 + y_off * 0.3, z_bar - 0.02)),
        ]
        add_tube_curve(bm_det, bar_pts, r_bar, segs=10, mat_idx=1, cap_start=True, cap_end=True)

    # Lower angled steel skid plate beneath push-bar
    add_beveled_box(
        bm_det,
        (0.0, y_front - 0.02, 0.22),
        (0.84, 0.24, 0.024),
        bevel_w=0.006,
        mat_idx=1,
        rot_euler=(math.radians(-26.0), 0, 0),
    )

    # 5. Fastback Rear Window Louvers (6 tiered matte-black aluminum slats nestled flush inside C-pillars!)
    for lv in range(6):
        t = lv / 5.0
        yy = lerp(-0.80, -1.78, t)
        zz = lerp(1.235, 0.945, t) + 0.015 * math.sin(t * math.pi)
        w_lv = lerp(1.04, 1.14, t)
        # Gently curved louver slat matching rear glass camber
        sl_pts = [
            Vector((-w_lv * 0.5, yy + 0.028, zz - 0.014)),
            Vector((0.0, yy, zz + 0.008)),
            Vector((w_lv * 0.5, yy + 0.028, zz - 0.014)),
        ]
        sl_frames = compute_parallel_frames(sl_pts, initial_up=Vector((0, 0, 1)))
        add_loft_tube(
            bm_det,
            sl_frames,
            lambda u: [(-0.064, 0.018), (0.064, -0.020), (0.064, -0.030), (-0.064, 0.008)],
            mat_idx=1,
            cap_start=True,
            cap_end=True,
        )
    # Twin vertical side louver spine rails
    for sx in (-1, 1):
        add_cylinder_strut(
            bm_det,
            (sx * 0.49, -0.78, 1.24),
            (sx * 0.54, -1.80, 0.94),
            0.013,
            0.013,
            segs=6,
            mat_idx=1,
        )

    # 6. Classic Chrome Bullet Side Mirrors + Sculpted Quarter-Panel Side Brake Scoops!
    for sx in (-1, 1):
        add_cylinder_strut(bm_det, (sx * 0.84, 0.44, 0.86), (sx * 0.93, 0.41, 0.93), 0.015, 0.012, segs=8, mat_idx=2)
        add_cylinder_strut(bm_det, (sx * 0.93, 0.48, 0.935), (sx * 0.93, 0.35, 0.935), 0.026, 0.046, segs=12, mat_idx=2)
        # Sculpted Mustang/Charger side quarter intake scoop ahead of rear arch!
        add_beveled_box(
            bm_det,
            (sx * 0.910, -0.76, 0.62),
            (0.060, 0.30, 0.155),
            bevel_w=0.016,
            mat_idx=0,
            rot_euler=(0, 0, math.radians(-sx * 4.0)),
        )
        add_beveled_box(
            bm_det,
            (sx * 0.925, -0.63, 0.62),
            (0.038, 0.048, 0.110),
            bevel_w=0.008,
            mat_idx=4,
        )

    # 7. Side-Exit Dual Chrome Exhaust Pipes along Rocker Panels (mat 2 = car_chrome)
    for sx in (-1, 1):
        # Main longitudinal collector side-pipe tucked beneath rocker
        add_cylinder_strut(
            bm_det,
            (sx * 0.845, 0.70, 0.195),
            (sx * 0.865, -0.74, 0.215),
            0.036,
            0.038,
            segs=12,
            mat_idx=2,
        )
        # Twin angled slash-cut chrome exhaust tips exiting just ahead of rear wheels!
        for ty_off in (-0.68, -0.78):
            p0 = Vector((sx * 0.79, ty_off + 0.05, 0.212))
            p1 = Vector((sx * 0.955, ty_off - 0.04, 0.218))
            add_cylinder_strut(bm_det, p0, p1, 0.032, 0.032, segs=12, mat_idx=2, cap_start=True, cap_end=False)
            add_cylinder_strut(bm_det, p0 + Vector((sx * 0.04, 0, 0)), p1 + Vector((sx * 0.002, 0, 0)), 0.025, 0.025, segs=10, mat_idx=4, cap_start=True, cap_end=False)

    # 8. Integrated Rear Ducktail Spoiler Lip + Classic Triple-Bar Crimson Taillights!
    dt_pts = [
        Vector((lerp(-0.82, 0.82, k / 8.0), y_rear + 0.065 + 0.06 * ((k / 4.0 - 1.0) ** 2), 0.965 - 0.02 * ((k / 4.0 - 1.0) ** 2)))
        for k in range(9)
    ]
    dt_frames = compute_parallel_frames(dt_pts, initial_up=Vector((0, 0, 1)))
    add_loft_tube(
        bm_det,
        dt_frames,
        lambda u: [(-0.075, -0.024), (0.045, -0.036), (0.045, 0.038), (-0.065, 0.048)],
        mat_idx=0,
        cap_start=True,
        cap_end=True,
    )

    # Recessed dark tail fascia + iconic 3-bar Mustang crimson taillights per side (mat 7)
    add_beveled_box(bm_det, (0.0, y_rear + 0.105, 0.72), (1.58, 0.04, 0.20), bevel_w=0.012, mat_idx=4)
    for sx in (-1, 1):
        for bx in (0.44, 0.56, 0.68):
            # Chrome vertical bezel + glowing crimson lens bar!
            add_beveled_box(bm_det, (sx * bx, y_rear + 0.080, 0.72), (0.072, 0.034, 0.145), bevel_w=0.009, mat_idx=2)
            add_beveled_box(bm_det, (sx * bx, y_rear + 0.066, 0.72), (0.052, 0.022, 0.122), bevel_w=0.006, mat_idx=7)
    # Center chrome fuel-cap emblem medallion
    add_cylinder_strut(bm_det, (0.0, y_rear + 0.10, 0.72), (0.0, y_rear + 0.062, 0.72), 0.068, 0.062, segs=16, mat_idx=2)

    # 9. Dark Cabin Interior w/ Bucket Seats & Tubular Steel Rollcage + 4 Red Brake Calipers
    add_cabin_interior(bm_det, cfg, mat_interior=4, mat_cage=1)

    wheel_specs = [
        ("Wheel_FL", -1, (-wheel_x_f, y_fa, wheel_r_f), wheel_r_f, wheel_w_f, True),
        ("Wheel_FR",  1, ( wheel_x_f, y_fa, wheel_r_f), wheel_r_f, wheel_w_f, True),
        ("Wheel_RL", -1, (-wheel_x_r, y_ra, wheel_r_r), wheel_r_r, wheel_w_r, False),
        ("Wheel_RR",  1, ( wheel_x_r, y_ra, wheel_r_r), wheel_r_r, wheel_w_r, False),
    ]
    for _, s_sign, wpos, wr, _, is_front in wheel_specs:
        add_brake_caliper(bm_det, wpos, s_sign, wr * 0.58 * 0.77, front=is_front, mat_idx=5)

    bmesh.ops.recalc_face_normals(bm_det, faces=bm_det.faces)
    mark_sharp_by_angle(bm_det, angle_deg=44.0)
    obj_det = create_mesh_object("Muscle_Details", bm_det, body_mats)
    ensure_box_uvs_on_object(obj_det, scale=0.65, preserve_existing=True)
    apply_weighted_normals(obj_det, keep_sharp=True, weight=50)

    body_obj = join_objects([obj_shell, obj_gh, obj_gl, obj_det], "Muscle_Body")

    # 4 separate child deep-dish 5-spoke Torq-Thrust mag wheels pivoted at wheel centers!
    wheel_objs = []
    for wname, s_sign, wpos, wr, ww, _ in wheel_specs:
        w_obj = build_automotive_wheel(
            wname,
            side_sign=s_sign,
            radius=wr,
            width=ww,
            style="mag_muscle",
            mat_tire=mat_tire,
            mat_rim=mat_rim,
            mat_rotor=mat_steel_ram,
        )
        w_obj.location = Vector(wpos)
        w_obj.parent = body_obj
        wheel_objs.append(w_obj)

    return [body_obj] + wheel_objs


# ==============================================================================
# ASSET 3: MOUNTAIN SPORT SNOWMOBILE - sport_snowmobile.glb (~10K-15K tris)
# ==============================================================================
def build_sport_snowmobile():
    """
    Authentic Sculpted Mountain Sport Snowmobile (Ski-Doo Summit / Polaris RMK silhouette):
      - Dimensions: ~2.95m long x 1.16m wide x 1.18m tall, Y=0 flush, forward = glTF -Z (Blender +Y)
      - Separate steerable child nodes:
          * Handlebar_Steer  (pivoted at steering riser base!)
          * Ski_L            (left ski, pivoted at left spindle bolt!)
          * Ski_R            (right ski, pivoted at right spindle bolt!)
      - Sculpted angular-yet-smooth Sub-D front hood cowl & bellypan w/ intake louvers,
        twin recessed LED headlights, curved tinted wind-deflector screen & recessed gauge cluster,
        exposed tubular double A-arm front suspension w/ real helical coiled shock springs,
        twin curved deep-snow mountain skis w/ upturned tips, grab loops & carbide keels,
        narrow bolstered mountain seat & sculpted fuel tank, folded aluminum tunnel w/ running boards,
        taillight & rear snowflap, and deep-lug caterpillar rubber track w/ slide rails & bogie wheels!
    Materials:
      sled_cowl_paint, sled_black_plastic, sled_seat, sled_metal, sled_spring_accent,
      sled_windshield, sled_track_rubber, headlight_glow, taillight_glow
    """
    mat_cowl = get_or_create_material(
        "sled_cowl_paint",
        base_color=(0.82, 0.14, 0.055, 1.0),  # Alpine Crimson-Orange racing livery!
        metallic=0.35,
        roughness=0.22,
        coat_weight=0.95,
        coat_roughness=0.06,
    )
    mat_plastic = get_or_create_material(
        "sled_black_plastic",
        base_color=(0.055, 0.058, 0.064, 1.0),
        metallic=0.05,
        roughness=0.46,
    )
    mat_seat = get_or_create_material(
        "sled_seat",
        base_color=(0.062, 0.064, 0.070, 1.0),
        metallic=0.0,
        roughness=0.72,
    )
    mat_metal = get_or_create_material(
        "sled_metal",
        base_color=(0.68, 0.71, 0.75, 1.0),
        metallic=0.92,
        roughness=0.24,
    )
    mat_spring = get_or_create_material(
        "sled_spring_accent",
        base_color=(0.98, 0.42, 0.04, 1.0),  # High-vis alpine orange coil springs!
        metallic=0.25,
        roughness=0.28,
        coat_weight=0.7,
    )
    mat_wind = get_or_create_material(
        "sled_windshield",
        base_color=(0.03, 0.04, 0.055, 1.0),
        metallic=0.10,
        roughness=0.05,
        coat_weight=1.0,
        alpha=0.58,
    )
    mat_track = get_or_create_material(
        "sled_track_rubber",
        base_color=(0.045, 0.046, 0.050, 1.0),
        metallic=0.0,
        roughness=0.86,
    )
    mat_hl = get_or_create_material(
        "headlight_glow",
        base_color=(0.94, 0.98, 1.0, 1.0),
        roughness=0.08,
        emission_color=(0.82, 0.94, 1.0, 1.0),
        emission_strength=9.5,
    )
    mat_tl = get_or_create_material(
        "taillight_glow",
        base_color=(0.96, 0.06, 0.06, 1.0),
        roughness=0.10,
        emission_color=(1.0, 0.08, 0.08, 1.0),
        emission_strength=8.5,
    )

    body_mats = [
        mat_cowl,     # 0
        mat_plastic,  # 1
        mat_seat,     # 2
        mat_metal,    # 3
        mat_spring,   # 4
        mat_wind,     # 5
        mat_track,    # 6
        mat_hl,       # 7
        mat_tl,       # 8
    ]

    # ------------------------------------------------------------------
    # 1. SUB-D SCULPTED FRONT HOOD COWL, SIDE FAIRINGS & BELLYPAN (Mirrored + Subsurf L2!)
    # ------------------------------------------------------------------
    # Longitudinal stations from seat/tank bulkhead (y=0.05) forward to sharp nose beak (y=1.18)!
    bm_cowl = bmesh.new()
    cr = bm_cowl.edges.layers.float.new("crease_edge")

    # Stations: (y, z_bot, z_mid, z_ridge, z_top, x_bot, x_mid, x_ridge, x_top_in)
    cowl_stations = [
        (0.02, 0.36, 0.56, 0.72, 0.80, 0.21, 0.24, 0.20, 0.11),  # knee-grip console
        (0.28, 0.34, 0.56, 0.78, 0.88, 0.24, 0.32, 0.27, 0.14),  # wide console/dash cowling
        (0.56, 0.32, 0.54, 0.76, 0.86, 0.26, 0.37, 0.31, 0.14),  # wide engine side pods!
        (0.84, 0.34, 0.52, 0.68, 0.76, 0.22, 0.31, 0.24, 0.11),  # tapering nose hood
        (1.06, 0.40, 0.52, 0.61, 0.65, 0.14, 0.20, 0.15, 0.07),  # sharp aggressive brow
        (1.22, 0.47, 0.51, 0.55, 0.57, 0.04, 0.06, 0.04, 0.02),  # sleek nose beak tip!
    ]

    cowl_grid = []
    for y, zb, zm, zr, zt, xb, xm, xr, xt in cowl_stations:
        row = [
            bm_cowl.verts.new(Vector((0.0, y, zb - 0.03))),      # 0: bottom centerline keel
            bm_cowl.verts.new(Vector((xb, y, zb))),              # 1: bellypan chine
            bm_cowl.verts.new(Vector((xm, y, zm))),              # 2: outer flared side fairing
            bm_cowl.verts.new(Vector((xr, y, zr))),              # 3: sharp upper hood crease!
            bm_cowl.verts.new(Vector((xt, y, zt - 0.015))),      # 4: upper hood shoulder
            bm_cowl.verts.new(Vector((0.0, y, zt))),             # 5: hood spine centerline!
        ]
        cowl_grid.append(row)

    f_cowl = add_quad_grid(
        bm_cowl,
        cowl_grid,
        mat_idx=0,
        smooth=True,
        crease_layer=cr,
        crease_cols={1: 0.45, 2: 0.38, 3: 0.58, 5: 0.42},  # angular-yet-smooth modern snowmobile facets!
        crease_rows={0: 0.5, len(cowl_stations) - 1: 0.55},
    )
    # Assign lower bellypan faces to sled_black_plastic (mat 1), upper sculpted hood to sled_cowl_paint (mat 0)!
    for f in f_cowl:
        if f.calc_center_median().z < 0.48:
            f.material_index = 1

    # Cap front beak & rear console edge cleanly
    for end_row in (cowl_grid[0], cowl_grid[-1]):
        try:
            f = bm_cowl.faces.new(end_row)
            f.material_index = 1
        except ValueError:
            pass

    obj_cowl = finalize_subd_mesh("Sled_Cowl", bm_cowl, body_mats, mirror_x=True, subsurf_levels=2, angle_sharp_deg=48.0)

    # ------------------------------------------------------------------
    # 2. SUB-D BOLSTERED MOUNTAIN SEAT & FUEL TANK (Mirrored + Subsurf L2!)
    # ------------------------------------------------------------------
    bm_seat = bmesh.new()
    cr_s = bm_seat.edges.layers.float.new("crease_edge")

    # Runs from rear seat tail (y=-0.88) forward into contoured fuel tank (y=+0.22)!
    seat_stations = [
        (-0.86, 0.56, 0.64, 0.72, 0.11, 0.12, 0.06, 2),  # sleek tapered seat tail
        (-0.62, 0.54, 0.66, 0.78, 0.16, 0.17, 0.09, 2),  # rear bolster
        (-0.32, 0.52, 0.65, 0.76, 0.17, 0.18, 0.10, 2),  # rider saddle dish
        (-0.04, 0.52, 0.66, 0.79, 0.16, 0.17, 0.09, 2),  # front bolster rising to tank
        (0.14,  0.54, 0.70, 0.84, 0.18, 0.19, 0.11, 1),  # contoured knee-grip fuel tank!
        (0.30,  0.58, 0.74, 0.86, 0.16, 0.17, 0.10, 1),  # tank front meeting dash
    ]
    s_grid = []
    for y, zb, zm, zt, xb, xm, xt, _ in seat_stations:
        row = [
            bm_seat.verts.new(Vector((0.0, y, zb))),
            bm_seat.verts.new(Vector((xb, y, zb + 0.02))),
            bm_seat.verts.new(Vector((xm, y, zm))),
            bm_seat.verts.new(Vector((xt, y, zt - 0.015))),
            bm_seat.verts.new(Vector((0.0, y, zt))),
        ]
        s_grid.append(row)

    f_seat = add_quad_grid(
        bm_seat,
        s_grid,
        mat_idx=2,
        smooth=True,
        crease_layer=cr_s,
        crease_cols={1: 0.45},
        crease_rows={0: 0.4, len(seat_stations) - 1: 0.4},
    )
    for f in f_seat:
        if f.calc_center_median().y > 0.04:
            f.material_index = 1  # dark contoured fuel tank!
    for end_row in (s_grid[0], s_grid[-1]):
        try:
            f = bm_seat.faces.new(end_row)
            f.material_index = 1
        except ValueError:
            pass

    obj_seat = finalize_subd_mesh("Sled_Seat", bm_seat, body_mats, mirror_x=True, subsurf_levels=2, angle_sharp_deg=52.0)

    # ------------------------------------------------------------------
    # 3. SUB-D CURVED TINTED WIND-DEFLECTOR SCREEN (Mirrored + Subsurf L2!)
    # ------------------------------------------------------------------
    bm_ws = bmesh.new()
    ws_grid = []
    for iv in range(4):
        tv = iv / 3.0  # 0 = cowl base, 1 = swept upper deflector tip
        yy_c = lerp(0.84, 0.44, tv)
        zz_c = lerp(0.75, 1.07, tv ** 0.92) + 0.03 * math.sin(tv * math.pi)
        xw = lerp(0.24, 0.19, tv ** 1.1)
        row = []
        for ix in range(4):
            tx = ix / 3.0
            xx = xw * tx
            # Aggressive wraparound curved V-shield
            yy = yy_c - (tx * tx) * 0.22
            zz = zz_c - (tx * tx) * 0.075
            row.append(bm_ws.verts.new(Vector((xx, yy, zz))))
        ws_grid.append(row)
    add_quad_grid(bm_ws, ws_grid, mat_idx=0, smooth=True)
    obj_ws = finalize_subd_mesh("Sled_Windshield", bm_ws, [mat_wind], mirror_x=True, subsurf_levels=2, angle_sharp_deg=65.0)
    # Give windshield clean 5mm thickness via Solidify!
    m_sol = obj_ws.modifiers.new("Solidify", "SOLIDIFY")
    m_sol.thickness = 0.006
    apply_all_modifiers(obj_ws)

    # ------------------------------------------------------------------
    # 4. CHASSIS TUNNEL, DOUBLE A-ARM SUSPENSION, HELICAL COILOVERS,
    #    CATERPILLAR TRACK + BOGIES, GAUGE CLUSTER, LED LIGHTS & SNOWFLAP!
    # ------------------------------------------------------------------
    bm = bmesh.new()

    # 4A. Folded Aluminum Rear Tunnel Chassis & Perforated Running Boards (mat 3 = sled_metal, mat 0 = accent)
    tun_pts = [Vector((0.0, 0.10, 0.50)), Vector((0.0, -0.58, 0.51)), Vector((0.0, -1.24, 0.52))]
    tun_frames = compute_parallel_frames(tun_pts, initial_up=Vector((0, 0, 1)))
    add_loft_tube(
        bm,
        tun_frames,
        lambda u: [
            (-0.23, -0.10),
            (-0.22, 0.03),
            (-0.18, 0.065),
            (0.18, 0.065),
            (0.22, 0.03),
            (0.23, -0.10),
            (0.20, -0.10),
            (0.19, 0.025),
            (-0.19, 0.025),
            (-0.20, -0.10),
        ],
        mat_idx=3,
        cap_start=True,
        cap_end=True,
    )
    # Painted tunnel upper accent strip + flared aluminum mountain running boards!
    add_beveled_box(bm, (0.0, -0.96, 0.578), (0.35, 0.56, 0.024), bevel_w=0.008, mat_idx=0)
    for sx in (-1, 1):
        # Running board deck + rolled outer traction edge tube
        add_beveled_box(bm, (sx * 0.285, -0.44, 0.39), (0.145, 1.38, 0.024), bevel_w=0.006, mat_idx=3, rot_euler=(0, math.radians(-sx * 8.0), 0))
        add_cylinder_strut(bm, (sx * 0.355, 0.22, 0.38), (sx * 0.345, -1.12, 0.40), 0.014, 0.014, segs=8, mat_idx=1)
        # Footwell stirrup toe-hooks!
        add_tube_curve(
            bm,
            [
                Vector((sx * 0.22, 0.16, 0.41)),
                Vector((sx * 0.28, 0.24, 0.48)),
                Vector((sx * 0.35, 0.22, 0.40)),
            ],
            0.011,
            segs=7,
            mat_idx=3,
        )

    # 4B. Rear Grab Bumper + Glowing LED Taillight Bar + Angled Rubber Snowflap!
    rb_pts = [
        Vector((-0.23, -1.04, 0.52)),
        Vector((-0.24, -1.32, 0.54)),
        Vector((-0.18, -1.38, 0.55)),
        Vector((0.18, -1.38, 0.55)),
        Vector((0.24, -1.32, 0.54)),
        Vector((0.23, -1.04, 0.52)),
    ]
    add_tube_curve(bm, rb_pts, 0.015, segs=8, mat_idx=3)
    # Recessed LED taillight housing & glowing bar (mat 8 = taillight_glow)
    add_beveled_box(bm, (0.0, -1.24, 0.56), (0.28, 0.06, 0.055), bevel_w=0.010, mat_idx=1)
    add_beveled_box(bm, (0.0, -1.272, 0.562), (0.23, 0.018, 0.032), bevel_w=0.005, mat_idx=8)
    # Angled deep-snow rubber rear snowflap (mat 1)
    add_beveled_box(
        bm,
        (0.0, -1.32, 0.30),
        (0.39, 0.022, 0.44),
        bevel_w=0.007,
        mat_idx=1,
        rot_euler=(math.radians(-24.0), 0, 0),
    )

    # 4C. Front Tubular Bumper Hoop + Recessed Twin LED Headlights + Side Louvers + Gauge Cluster!
    fb_pts = [
        Vector((-0.22, 0.88, 0.40)),
        Vector((-0.24, 1.15, 0.46)),
        Vector((-0.14, 1.29, 0.50)),
        Vector((0.14, 1.29, 0.50)),
        Vector((0.24, 1.15, 0.46)),
        Vector((0.22, 0.88, 0.40)),
    ]
    add_tube_curve(bm, fb_pts, 0.016, segs=8, mat_idx=3)
    # Twin aggressive angled LED headlights embedded in hood brow (mat 7 = headlight_glow)!
    for sx in (-1, 1):
        add_beveled_box(
            bm,
            (sx * 0.135, 1.00, 0.655),
            (0.155, 0.11, 0.065),
            bevel_w=0.014,
            mat_idx=1,
            rot_euler=(math.radians(-24.0), math.radians(sx * 16.0), math.radians(-sx * 28.0)),
        )
        add_beveled_box(
            bm,
            (sx * 0.138, 1.035, 0.662),
            (0.132, 0.035, 0.042),
            bevel_w=0.008,
            mat_idx=7,
            rot_euler=(math.radians(-24.0), math.radians(sx * 16.0), math.radians(-sx * 28.0)),
        )
        # Side intake vent louvers on hood pods
        for lv in range(4):
            yl = lerp(0.44, 0.74, lv / 3.0)
            add_beveled_box(
                bm,
                (sx * 0.34, yl, 0.62),
                (0.024, 0.045, 0.11),
                bevel_w=0.005,
                mat_idx=1,
                rot_euler=(0, math.radians(sx * 18.0), math.radians(-sx * 12.0)),
            )

    # Recessed digital cockpit gauge cluster behind windshield!
    add_beveled_box(bm, (0.0, 0.56, 0.88), (0.24, 0.11, 0.095), bevel_w=0.016, mat_idx=1, rot_euler=(math.radians(32.0), 0, 0))
    add_beveled_box(bm, (0.0, 0.515, 0.885), (0.19, 0.018, 0.068), bevel_w=0.004, mat_idx=7, rot_euler=(math.radians(32.0), 0, 0))

    # 4D. Exposed Tubular Double A-Arm Front Suspension + Helical Coiled Shock Springs!
    ski_x = 0.49
    ski_y = 0.86
    ski_z_pivot = 0.115
    for sx in (-1, 1):
        # Upright forged aluminum ski spindle column (connecting upper/lower ball joints down to ski pivot!)
        sp_top = Vector((sx * (ski_x - 0.045), ski_y - 0.04, 0.44))
        sp_bot = Vector((sx * ski_x, ski_y, ski_z_pivot + 0.02))
        add_cylinder_strut(bm, sp_bot, sp_top, 0.022, 0.020, segs=10, mat_idx=3)
        # Lower A-arm (two heavy steel tubes from front bulkhead out to lower spindle!)
        lo_joint = Vector((sx * (ski_x - 0.012), ski_y - 0.01, 0.22))
        add_cylinder_strut(bm, (sx * 0.18, 0.96, 0.33), lo_joint, 0.015, 0.014, segs=8, mat_idx=3)
        add_cylinder_strut(bm, (sx * 0.20, 0.58, 0.31), lo_joint, 0.015, 0.014, segs=8, mat_idx=3)
        # Upper A-arm (two tubes from upper chassis bulkhead out to spindle top!)
        add_cylinder_strut(bm, (sx * 0.19, 0.92, 0.50), sp_top, 0.013, 0.012, segs=8, mat_idx=1)
        add_cylinder_strut(bm, (sx * 0.21, 0.62, 0.48), sp_top, 0.013, 0.012, segs=8, mat_idx=1)
        # Steering tie-rod
        add_cylinder_strut(bm, (sx * 0.14, 0.72, 0.42), (sx * (ski_x - 0.04), ski_y - 0.07, 0.38), 0.009, 0.009, segs=6, mat_idx=3)

        # Exposed Coilover Shock Absorber w/ REAL HELICAL ACCENT SPRING (mat 4 = sled_spring_accent)!
        sh_top = Vector((sx * 0.20, 0.78, 0.63))
        sh_bot = Vector((sx * (ski_x - 0.08), ski_y - 0.05, 0.25))
        # Shock damper piston & reservoir cylinder
        add_cylinder_strut(bm, sh_top, sh_bot, 0.014, 0.012, segs=10, mat_idx=3)
        add_cylinder_strut(bm, sh_top, lerp(sh_top, sh_bot, 0.42), 0.022, 0.022, segs=10, mat_idx=1)
        # Real helical coil spring wrapping shock shaft!
        sh_dir = (sh_bot - sh_top).normalized()
        sh_ref = Vector((0, 1, 0))
        sh_r1 = sh_dir.cross(sh_ref).normalized()
        sh_r2 = sh_r1.cross(sh_dir).normalized()
        coil_pts = []
        n_turns = 7
        n_cpts = n_turns * 8 + 1
        for ci in range(n_cpts):
            t = ci / (n_cpts - 1)
            ang = t * n_turns * 2.0 * math.pi
            center_p = lerp(sh_top, sh_bot, lerp(0.14, 0.86, t))
            coil_pts.append(center_p + (sh_r1 * math.cos(ang) + sh_r2 * math.sin(ang)) * 0.032)
        add_tube_curve(bm, coil_pts, 0.0072, segs=6, mat_idx=4, cap_start=True, cap_end=True)

    # 4E. Ribbed Deep-Lug Caterpillar Rubber Track + Slide Rails + Drive Sprocket & Bogie Wheels!
    # Closed stadium-loop path in YZ plane (bottom flush at Z=0.005 + lugs flush at Z=0.000!)
    # Track spans y = -1.16 (rear idler) to y = +0.26 (front drive sprocket), width = 0.38m!
    track_w = 0.38
    y_tr_rear = -1.10
    y_tr_front = 0.22
    r_rear = 0.135
    r_front = 0.145
    z_rear = r_rear + 0.022   # bottom belt + 22mm paddle lug touches Z=0!
    z_front = r_front + 0.065  # slightly upturned front approach angle over snow!

    # Sample closed loop centerline (y, z) around track stadium!
    loop_yz = []
    # Bottom ground-contact run (front -> rear)
    for k in range(8):
        t = k / 7.0
        loop_yz.append((lerp(y_tr_front - 0.06, y_tr_rear, t), lerp(0.038, 0.024, t)))
    # Rear idler wheel wrap (-90 deg -> +90 deg around rear axle)
    for k in range(1, 7):
        a = lerp(-math.pi * 0.5, math.pi * 0.5, k / 6.0)
        loop_yz.append((y_tr_rear - r_rear * math.cos(a), z_rear + r_rear * math.sin(a)))
    # Top return run (rear -> front under tunnel)
    for k in range(1, 7):
        t = k / 6.0
        loop_yz.append((lerp(y_tr_rear, y_tr_front, t), lerp(z_rear + r_rear, z_front + r_front, t)))
    # Front sprocket wrap (+90 deg -> -120 deg)
    for k in range(1, 7):
        a = lerp(math.pi * 0.5, -math.pi * 0.65, k / 6.0)
        loop_yz.append((y_tr_front + r_front * math.cos(a), z_front + r_front * math.sin(a)))

    # Extrude track rubber belt ring (thickness 22mm!) across track_w
    n_lp = len(loop_yz)
    belt_in = []
    belt_out = []
    for i in range(n_lp):
        y0, z0 = loop_yz[(i - 1) % n_lp]
        y1, z1 = loop_yz[(i + 1) % n_lp]
        ty, tz = y1 - y0, z1 - z0
        tlen = max(1e-6, math.hypot(ty, tz))
        # Outward normal in YZ plane
        ny, nz = tz / tlen, -ty / tlen
        # Check outward direction relative to loop centroid (-0.45, 0.18)
        cy_c, cz_c = -0.45, 0.18
        if ny * (loop_yz[i][0] - cy_c) + nz * (loop_yz[i][1] - cz_c) < 0:
            ny, nz = -ny, -nz
        belt_in.append((loop_yz[i][0], loop_yz[i][1]))
        belt_out.append((loop_yz[i][0] + ny * 0.020, loop_yz[i][1] + nz * 0.020, ny, nz))

    hw_tr = track_w * 0.5
    v_in_l = [bm.verts.new((-hw_tr, p[0], p[1])) for p in belt_in]
    v_in_r = [bm.verts.new(( hw_tr, p[0], p[1])) for p in belt_in]
    v_out_l = [bm.verts.new((-hw_tr, p[0], p[1])) for p in belt_out]
    v_out_r = [bm.verts.new(( hw_tr, p[0], p[1])) for p in belt_out]

    for i in range(n_lp):
        j = (i + 1) % n_lp
        for quad in (
            (v_out_l[i], v_out_r[i], v_out_r[j], v_out_l[j]),  # outer tread
            (v_in_r[i], v_in_l[i], v_in_l[j], v_in_r[j]),      # inner belt
            (v_in_l[i], v_out_l[i], v_out_l[j], v_in_l[j]),    # left edge
            (v_out_r[i], v_in_r[i], v_in_r[j], v_out_r[j]),    # right edge
        ):
            try:
                f = bm.faces.new(quad)
                f.material_index = 6
                f.smooth = True
            except ValueError:
                pass

    # Sculpted Deep-Powder Transverse Rubber Paddle Lugs all around caterpillar track!
    for i in range(n_lp):
        oy, oz, ny, nz = belt_out[i]
        # Only place paddle lugs cleanly along loop (26 crisp deep-powder cleats!)
        ang_x = math.atan2(ny, nz)
        lug_pos = Vector((0.0, oy + ny * 0.012, max(0.012, oz + nz * 0.012)))
        add_beveled_box(
            bm,
            lug_pos,
            (track_w * 0.96, 0.022, 0.026),
            bevel_w=0.005,
            mat_idx=6,
            rot_euler=(-ang_x, 0, 0),
        )

    # Interior Skid Frame: Twin Aluminum Slide Rails + Bogie Wheels + Drive Sprocket + Rear Skid Shock!
    for sx in (-0.135, 0.135):
        add_beveled_box(bm, (sx, -0.46, 0.085), (0.026, 1.18, 0.055), bevel_w=0.006, mat_idx=3)
    # Drive sprocket (front), rear idler wheels, and mid bogie wheels!
    bogie_specs = [
        (y_tr_front, z_front, 0.125, (-0.12, 0.12), 1),  # front drive sprockets
        (y_tr_rear,  z_rear,  0.115, (-0.14, 0.0, 0.14), 1),  # rear idler trio!
        (-0.82, 0.105, 0.068, (-0.155, 0.155), 1),
        (-0.50, 0.110, 0.068, (-0.155, 0.155), 1),
        (-0.18, 0.120, 0.068, (-0.155, 0.155), 1),
        (-0.55, 0.275, 0.064, (-0.135, 0.135), 1),  # upper carrier wheels!
    ]
    for by, bz, br, x_list, m_i in bogie_specs:
        # Cross axle shaft
        add_cylinder_strut(bm, (-0.16, by, bz), (0.16, by, bz), 0.014, 0.014, segs=8, mat_idx=3)
        for bx in x_list:
            add_cylinder_strut(bm, (bx - 0.016, by, bz), (bx + 0.016, by, bz), br, br, segs=16, mat_idx=m_i)
            add_cylinder_strut(bm, (bx - 0.020, by, bz), (bx + 0.020, by, bz), br * 0.45, br * 0.45, segs=12, mat_idx=3)

    # Rear skid suspension torque arms + angled rear coil shock!
    for sx in (-0.11, 0.11):
        add_cylinder_strut(bm, (sx, -0.18, 0.10), (sx, -0.02, 0.40), 0.016, 0.016, segs=8, mat_idx=3)
        add_cylinder_strut(bm, (sx, -0.78, 0.10), (sx, -0.58, 0.42), 0.016, 0.016, segs=8, mat_idx=3)
    add_cylinder_strut(bm, (0.0, -0.22, 0.14), (0.0, -0.58, 0.36), 0.024, 0.024, segs=10, mat_idx=4)

    for v in bm.verts:
        if v.co.z < 0.0:
            v.co.z = 0.0
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mark_sharp_by_angle(bm, angle_deg=44.0)
    obj_mech = create_mesh_object("Sled_ChassisMech", bm, body_mats)
    ensure_box_uvs_on_object(obj_mech, scale=0.85, preserve_existing=True)
    apply_weighted_normals(obj_mech, keep_sharp=True, weight=50)

    body_obj = join_objects([obj_cowl, obj_seat, obj_ws, obj_mech], "Snowmobile_Body")

    # ------------------------------------------------------------------
    # 5. SEPARATE CHILD NODE: Handlebar_Steer (Pivoted cleanly at steering riser!)
    # ------------------------------------------------------------------
    hb_pivot = Vector((0.0, 0.34, 0.78))
    bm_hb = bmesh.new()
    # Steering stem riser post + CNC machined clamp block (mat 3 = sled_metal)
    add_cylinder_strut(bm_hb, (0.0, 0.0, -0.04), (0.0, -0.05, 0.20), 0.020, 0.020, segs=10, mat_idx=3)
    add_beveled_box(bm_hb, (0.0, -0.05, 0.21), (0.10, 0.052, 0.048), bevel_w=0.008, mat_idx=3)
    # Swept mountain handlebars with upturned J-hook bar ends!
    hb_pts = [
        Vector((-0.41, -0.09, 0.255)),
        Vector((-0.36, -0.12, 0.240)),
        Vector((-0.24, -0.08, 0.225)),
        Vector((-0.08, -0.05, 0.220)),
        Vector((0.08, -0.05, 0.220)),
        Vector((0.24, -0.08, 0.225)),
        Vector((0.36, -0.12, 0.240)),
        Vector((0.41, -0.09, 0.255)),
    ]
    add_tube_curve(bm_hb, hb_pts, 0.013, segs=10, mat_idx=3)
    # Rubber heated hand grips + mountain grab strap loop in center!
    for sx in (-1, 1):
        add_cylinder_strut(
            bm_hb,
            (sx * 0.23, -0.078, 0.225),
            (sx * 0.37, -0.120, 0.242),
            0.019,
            0.019,
            segs=10,
            mat_idx=1,
        )
        # Brake lever (left) & thumb throttle paddle (right)
        add_beveled_box(bm_hb, (sx * 0.25, -0.035, 0.212), (0.10, 0.016, 0.020), bevel_w=0.004, mat_idx=3, rot_euler=(0, 0, sx * math.radians(-16.0)))
        # Aerodynamic sculpted mountain handguards swept sleekly forward of grips!
        add_beveled_box(
            bm_hb,
            (sx * 0.31, -0.015, 0.245),
            (0.16, 0.028, 0.088),
            bevel_w=0.012,
            mat_idx=0,
            rot_euler=(math.radians(-38.0), math.radians(sx * 10.0), math.radians(-sx * 22.0)),
        )
        add_cylinder_strut(bm_hb, (sx * 0.21, -0.068, 0.224), (sx * 0.27, -0.020, 0.240), 0.008, 0.008, segs=6, mat_idx=1)

    # Flexible mountain grab strap hoop arched above center bar!
    strap_pts = [
        Vector((-0.09, -0.05, 0.225)),
        Vector((-0.06, -0.04, 0.335)),
        Vector((0.0, -0.035, 0.365)),
        Vector((0.06, -0.04, 0.335)),
        Vector((0.09, -0.05, 0.225)),
    ]
    add_tube_curve(bm_hb, strap_pts, 0.011, segs=8, mat_idx=1)

    bmesh.ops.recalc_face_normals(bm_hb, faces=bm_hb.faces)
    mark_sharp_by_angle(bm_hb, angle_deg=44.0)
    hb_obj = create_mesh_object("Handlebar_Steer", bm_hb, body_mats)
    ensure_box_uvs_on_object(hb_obj, scale=1.2, preserve_existing=True)
    apply_weighted_normals(hb_obj, keep_sharp=True, weight=50)
    hb_obj.location = hb_pivot
    hb_obj.parent = body_obj

    # ------------------------------------------------------------------
    # 6. SEPARATE CHILD NODES: Ski_L & Ski_R (Deep-Snow Mountain Skis!)
    # ------------------------------------------------------------------
    def build_mountain_ski(name, pivot_world):
        bm_sk = bmesh.new()
        # Local origin (0,0,0) = exact spindle bolt pivot! Bottom keel + carbide sits flush at world Z=0.000!
        z_sole = -pivot_world.z + 0.025
        # Sculpted curved mountain ski blade (1.12m long: y from -0.44 tail to +0.68 upturned tip!)
        # Stations: (y, z, half_width, thickness)
        ski_pts = [
            (-0.44, z_sole + 0.025),
            (-0.34, z_sole),
            (-0.10, z_sole),
            (0.14,  z_sole),
            (0.32,  z_sole + 0.018),
            (0.46,  z_sole + 0.068),
            (0.56,  z_sole + 0.145),
            (0.62,  z_sole + 0.235),
        ]
        s_frames = compute_parallel_frames([Vector((0.0, y, z)) for y, z in ski_pts], initial_up=Vector((1, 0, 0)))

        def ski_prof(u):
            # Wider deep-powder paddle nose tapering slightly at tip & tail, with sculpted center rib!
            hw = 0.088 * (1.0 - 0.18 * (2.0 * u - 1.0) ** 2)
            # In frame: right is +X? Wait: tangent is +Y/+Z, initial_up is +X -> up=+X, right=tan x up = -Z/+Y (normal to blade!)
            # Profile coords: (px along blade normal, py along X width!)
            return [
                (-0.010, -hw),
                (0.010, -hw * 0.94),
                (0.014, -hw * 0.35),
                (0.024, 0.0),         # raised central stiffener spine!
                (0.014, hw * 0.35),
                (0.010, hw * 0.94),
                (-0.010, hw),
                (-0.016, 0.016),      # deep snow-tracking keel ridge underneath!
                (-0.016, -0.016),
            ]

        add_loft_tube(bm_sk, s_frames, ski_prof, mat_idx=1, cap_start=True, cap_end=True, smooth_ring=True)

        # Steel carbide wear-bar runner flush along bottom keel (touches exact world Z=0.000!)
        add_beveled_box(bm_sk, (0.0, -0.06, -pivot_world.z + 0.009), (0.018, 0.56, 0.018), bevel_w=0.004, mat_idx=3)

        # Spindle mounting saddle brackets straddling the pivot bolt!
        for sx_b in (-0.038, 0.038):
            add_beveled_box(bm_sk, (sx_b, 0.0, z_sole + 0.055), (0.016, 0.16, 0.095), bevel_w=0.004, mat_idx=1)
        add_cylinder_strut(bm_sk, (-0.052, 0.0, 0.0), (0.052, 0.0, 0.0), 0.014, 0.014, segs=8, mat_idx=3)

        # Iconic curved painted/accent ski tip grab loop (mat 0 = sled_cowl_paint)
        loop_pts = [
            Vector((0.0, 0.36, z_sole + 0.045)),
            Vector((0.0, 0.38, z_sole + 0.165)),
            Vector((0.0, 0.48, z_sole + 0.255)),
            Vector((0.0, 0.59, z_sole + 0.250)),
            Vector((0.0, 0.62, z_sole + 0.220)),
        ]
        add_tube_curve(bm_sk, loop_pts, 0.015, segs=8, mat_idx=0)

        bmesh.ops.recalc_face_normals(bm_sk, faces=bm_sk.faces)
        mark_sharp_by_angle(bm_sk, angle_deg=44.0)
        obj_sk = create_mesh_object(name, bm_sk, body_mats)
        ensure_box_uvs_on_object(obj_sk, scale=1.2, preserve_existing=True)
        apply_weighted_normals(obj_sk, keep_sharp=True, weight=50)
        obj_sk.location = pivot_world
        obj_sk.parent = body_obj
        return obj_sk

    ski_l = build_mountain_ski("Ski_L", Vector((-ski_x, ski_y, ski_z_pivot)))
    ski_r = build_mountain_ski("Ski_R", Vector(( ski_x, ski_y, ski_z_pivot)))

    return [body_obj, hb_obj, ski_l, ski_r]


# ==============================================================================
# ASSET 4: ALPINE SPRUCE SNOW TREE - alpine_spruce_snow.glb (~6K-9K tris, ~11m)
# ==============================================================================
def build_alpine_spruce_snow():
    """
    Real Organic Tapered Snow-Laden Alpine Spruce Tree (Picea engelmannii, ~11m tall, ~6.8K-8.5K tris):
      - ZERO green cone primitives!
      - Organic fluted tapering bark trunk (spruce_bark) w/ buttressed root flare flush at Y=0
      - 13 irregular whorled tiers of curved, snow-weighed drooping radial woody branches
      - 300+ layered cupped arched [0,1] UV foliage bough cards (spruce_bough_cards, double-sided!)
      - Sculpted pillowy snow-cap cushions (snow_cap) nestled naturally along the upper side of boughs!
    Materials:
      spruce_bark, spruce_bough_cards (double-sided), snow_cap
    """
    rng = random.Random(4207)

    mat_bark = get_or_create_material(
        "spruce_bark",
        base_color=(0.15, 0.11, 0.085, 1.0),
        metallic=0.0,
        roughness=0.88,
    )
    mat_boughs = get_or_create_material(
        "spruce_bough_cards",
        base_color=(0.085, 0.195, 0.115, 1.0),
        metallic=0.0,
        roughness=0.62,
        double_sided=True,
    )
    mat_snow = get_or_create_material(
        "snow_cap",
        base_color=(0.90, 0.94, 0.98, 1.0),
        metallic=0.0,
        roughness=0.46,
        coat_weight=0.25,
        coat_roughness=0.35,
    )

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()

    # 1. Organic Fluted Tapered Trunk w/ Buttressed Root Flare (Z = 0.0 .. 10.65m!)
    trunk_h = 10.65
    n_tpts = 14
    trunk_pts = []
    for i in range(n_tpts):
        t = i / (n_tpts - 1)
        z = t * trunk_h
        # Subtle organic alpine wind-lean curvature
        ox = 0.09 * math.sin(t * math.pi * 1.15)
        oy = 0.06 * math.sin(t * math.pi * 1.6 + 0.5)
        trunk_pts.append(Vector((ox, oy, z)))
    t_frames = compute_parallel_frames(trunk_pts, initial_up=Vector((1, 0, 0)))

    def trunk_prof(u):
        # Buttressed 5-lobe root flare at base tapering smoothly up to narrow spire!
        flare = 0.13 * math.exp(-u * 12.0)
        r_base = lerp(0.24, 0.022, u ** 0.85)
        segs = 10
        pts = []
        for k in range(segs):
            a = 2.0 * math.pi * k / segs
            flute = 1.0 + (0.22 * math.exp(-u * 8.0) + 0.05) * math.cos(5.0 * a + u * 2.5)
            rr = (r_base + flare) * flute
            pts.append((rr * math.cos(a), rr * math.sin(a)))
        return pts

    add_loft_tube(bm, t_frames, trunk_prof, mat_idx=0, cap_start=True, cap_end=True, smooth_ring=True, v_scale=6.0)

    def eval_trunk(z):
        t = clamp(z / trunk_h, 0.0, 1.0)
        ox = 0.09 * math.sin(t * math.pi * 1.15)
        oy = 0.06 * math.sin(t * math.pi * 1.6 + 0.5)
        return Vector((ox, oy, z))

    # Helper: Add a cupped, gently arched [0,1]x[0,1] UV spruce bough frond card!
    # Built as a 2x1 or 2x2 curved quad grid (4 or 8 tris) so needles droop naturally & catch 3D light!
    card_count = 0

    def add_bough_card(origin, fwd_dir, up_dir, length, width, arch_drop=0.06, cup=0.05, sub_u=2, sub_v=2):
        nonlocal card_count
        fwd = fwd_dir.normalized()
        rt = fwd.cross(up_dir)
        if rt.length < 1e-5:
            rt = fwd.cross(Vector((1, 0, 0)))
        rt.normalize()
        up = rt.cross(fwd).normalized()

        grid = []
        for iv in range(sub_v + 1):
            tv = iv / sub_v  # 0 = stem base, 1 = feathery needle tip
            row = []
            # Natural elliptical/lanceolate spruce bough outline taper
            w_t = width * (0.42 + 0.58 * math.sin(tv * math.pi * 0.88 + 0.15))
            # Gentle graceful snow-weighed droop along card length
            dz_arch = -arch_drop * (tv ** 1.7) + arch_drop * 0.25 * math.sin(tv * math.pi)
            for iu in range(sub_u + 1):
                tu = iu / sub_u  # 0 .. 1 across width
                s_u = (tu - 0.5) * 2.0  # -1 .. +1
                # Cupped V-dihedral & subtle downward edge curl!
                dz_cup = -cup * (s_u * s_u)
                pos = origin + fwd * (tv * length) + rt * (s_u * w_t * 0.5) + up * (dz_arch + dz_cup)
                row.append(bm.verts.new(pos))
            grid.append(row)

        for iv in range(sub_v):
            for iu in range(sub_u):
                v00 = grid[iv][iu]
                v01 = grid[iv][iu + 1]
                v11 = grid[iv + 1][iu + 1]
                v10 = grid[iv + 1][iu]
                try:
                    f = bm.faces.new((v00, v01, v11, v10))
                except ValueError:
                    continue
                f.material_index = 1  # spruce_bough_cards!
                f.smooth = True
                u0, u1 = iu / sub_u, (iu + 1) / sub_u
                vv0, vv1 = iv / sub_v, (iv + 1) / sub_v
                for l, uv in zip(f.loops, ((u0, vv0), (u1, vv0), (u1, vv1), (u0, vv1))):
                    l[uv_layer].uv = uv
        card_count += 1

    # Helper: Add an organic sculpted pillowy snow-cap cushion resting ON TOP of a drooping bough!
    def add_snow_pillow(center, fwd_dir, length, width, thickness):
        fwd = fwd_dir.normalized()
        up_w = Vector((0, 0, 1))
        rt = fwd.cross(up_w)
        if rt.length < 1e-5:
            rt = Vector((1, 0, 0))
        rt.normalize()
        up = rt.cross(fwd).normalized()

        # Sculpted soft 3-ring pillowed loaf (low-poly smoothed ellipsoid w/ flat underside & organic lumpiness!)
        res = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
        verts = res["verts"]
        vset = set(verts)
        seed_p = center * 1.37
        for v in verts:
            lx, ly, lz = v.co.x, v.co.y, v.co.z
            # Flatten bottom slightly so snow sits snugly onto bough needles; plump rounded pillow top!
            if lz < 0.0:
                lz *= 0.32
            else:
                lz = (lz ** 0.82) * 1.15
            # Taper slightly toward branch tip (+ly)
            taper = 1.0 - 0.25 * max(0.0, ly)
            # Gentle wind-drifted snow lumpiness
            n_val = noise.noise(seed_p + Vector((lx * 1.4, ly * 1.4, lz * 1.4)))
            p_world = (
                center
                + rt * (lx * width * 0.5 * taper * (1.0 + 0.14 * n_val))
                + fwd * (ly * length * 0.5 * (1.0 + 0.10 * n_val))
                + up * (lz * thickness * (1.0 + 0.18 * n_val))
            )
            v.co = p_world
        for f in bm.faces:
            if all(v in vset for v in f.verts):
                f.material_index = 2  # snow_cap!
                f.smooth = True
                box_uv_continuous_bmesh(bm, scale=0.6, faces=[f])

    # 2. 14 Irregular Whorled Tiers of Drooping Branches + 350+ Layered UV Bough Cards + Snow Cushions!
    n_tiers = 14
    for ti in range(n_tiers):
        tt = ti / (n_tiers - 1)  # 0 = bottom wide tier (Z~1.75m), 1 = snow-laden spire top (Z~10.35m)
        z_tier = lerp(1.75, 10.35, tt ** 0.94)
        # Authentic Rocky Mountain alpine spruce silhouette: fuller upper-mid crown tapering organically to spire!
        envelope = ((1.0 - tt) ** 0.72) * (0.88 + 0.18 * math.sin(tt * math.pi * 1.4 + 0.25))
        b_len_base = max(0.38, 2.02 * envelope)
        n_branches = max(4, int(round(lerp(8.0, 4.5, tt))))
        ang_offset = ti * 1.18 + rng.uniform(-0.2, 0.2)

        for bi in range(n_branches):
            az = ang_offset + (2.0 * math.pi * bi / n_branches) + rng.uniform(-0.22, 0.22)
            z_b = z_tier + rng.uniform(-0.18, 0.18)
            b_len = b_len_base * rng.uniform(0.86, 1.14)
            origin = eval_trunk(z_b)
            rad_dir = Vector((math.cos(az), math.sin(az), 0.0))
            side_dir = Vector((-math.sin(az), math.cos(az), 0.0))

            # Sweeping snow-weighed drooping woody branch curve (droops down, then curls gracefully up at tip!)
            droop = b_len * lerp(0.32, 0.10, tt)
            tip_lift = b_len * lerp(0.12, 0.18, tt)
            b_pts = [
                origin,
                origin + rad_dir * (b_len * 0.34) + Vector((0, 0, -droop * 0.45)),
                origin + rad_dir * (b_len * 0.72) + Vector((0, 0, -droop)) + side_dir * rng.uniform(-0.08, 0.08),
                origin + rad_dir * b_len + Vector((0, 0, -droop + tip_lift)) + side_dir * rng.uniform(-0.10, 0.10),
            ]
            r_b0 = max(0.014, 0.052 * (1.0 - 0.70 * tt))
            add_tube_curve(bm, b_pts, r_b0, segs=5, mat_idx=0, cap_start=False, cap_end=True, radius_end=r_b0 * 0.25)

            # Attach 4 to 6 lush layered cupped [0,1] UV foliage bough cards per branch!
            n_cards = 6 if tt < 0.42 else (5 if tt < 0.76 else 4)
            for ci in range(n_cards):
                ct = lerp(0.16, 0.94, ci / max(1, n_cards - 1))
                if ct < 0.5:
                    p_att = lerp(b_pts[0], b_pts[2], ct * 2.0)
                    b_tan = (b_pts[2] - b_pts[0]).normalized()
                else:
                    p_att = lerp(b_pts[2], b_pts[3], (ct - 0.5) * 2.0)
                    b_tan = (b_pts[3] - b_pts[2]).normalized()

                fan_angle = 0.0 if ci == n_cards - 1 else (1 if ci % 2 == 0 else -1) * rng.uniform(0.38, 0.78)
                c_dir = (
                    b_tan * math.cos(fan_angle)
                    + side_dir * math.sin(fan_angle)
                    + Vector((0, 0, rng.uniform(-0.20, 0.10)))
                ).normalized()
                c_up = Vector((0, 0, 1)) + side_dir * rng.uniform(-0.25, 0.25)
                c_len = max(0.40, b_len * lerp(0.58, 0.46, ct) * rng.uniform(0.88, 1.15))
                c_wid = c_len * rng.uniform(0.64, 0.82)
                add_bough_card(
                    p_att - c_dir * 0.08,
                    c_dir,
                    c_up,
                    length=c_len,
                    width=c_wid,
                    arch_drop=c_len * 0.14,
                    cup=c_wid * 0.14,
                    sub_u=2,
                    sub_v=2 if tt < 0.28 else 1,
                )

            # Place 1-2 sculpted pillowy snow cushions resting naturally on TOP of this bough!
            if b_len > 0.72:
                for st_frac, w_sc, l_sc, th_sc in ((0.42, 0.58, 0.52, 0.17), (0.78, 0.50, 0.48, 0.14)):
                    p_s = lerp(b_pts[1], b_pts[2], st_frac) if st_frac < 0.6 else lerp(b_pts[2], b_pts[3], 0.55)
                    add_snow_pillow(
                        p_s + Vector((0, 0, 0.095)),
                        rad_dir + Vector((0, 0, -0.22)),
                        length=b_len * l_sc,
                        width=b_len * w_sc * 0.78,
                        thickness=th_sc * lerp(1.15, 0.78, tt),
                    )
            else:
                add_snow_pillow(
                    b_pts[2] + Vector((0, 0, 0.075)),
                    rad_dir + Vector((0, 0, -0.15)),
                    length=max(0.38, b_len * 0.82),
                    width=max(0.34, b_len * 0.72),
                    thickness=0.125,
                )

    # 3. Lush Alpine Spire Crown Leader Cards + Snow Crown Tuft (~10.1m -> 11.0m!)
    top_base = eval_trunk(10.05)
    for k in range(12):
        az = k * math.pi * 0.38 + rng.uniform(-0.15, 0.15)
        z_off = lerp(0.0, 0.82, k / 11.0)
        d = Vector((math.cos(az) * 0.62, math.sin(az) * 0.62, 0.65)).normalized()
        add_bough_card(
            top_base + Vector((0, 0, z_off)),
            d,
            Vector((0, 0, 1)),
            length=lerp(0.68, 0.30, k / 11.0),
            width=lerp(0.46, 0.22, k / 11.0),
            arch_drop=0.05,
            cup=0.04,
            sub_u=2,
            sub_v=1,
        )
    add_snow_pillow(top_base + Vector((0, 0, 0.45)), Vector((0.15, 0.1, 0.9)), length=0.52, width=0.50, thickness=0.22)
    add_snow_pillow(top_base + Vector((0, 0, 0.76)), Vector((-0.1, 0.1, 0.9)), length=0.36, width=0.34, thickness=0.20)

    # Guarantee exact flush ground contact at Z=0.000 (clamp any overhanging card/root below Z=0!)
    for v in bm.verts:
        if v.co.z < 0.0:
            v.co.z = 0.0

    print(f"    [AlpineSpruce] Generated {card_count} cupped [0,1] UV foliage bough cards!")

    # Keep explicit [0,1] UVs on bough cards; recalc normals carefully without flipping double-sided cards
    bmesh.ops.recalc_face_normals(bm, faces=[f for f in bm.faces if f.material_index != 1])
    mark_sharp_by_angle(bm, angle_deg=60.0)
    obj = create_mesh_object("AlpineSpruceSnow", bm, [mat_bark, mat_boughs, mat_snow])
    ensure_box_uvs_on_object(obj, scale=0.45, preserve_existing=True)
    apply_weighted_normals(obj, keep_sharp=True, weight=50)
    return [obj]


# ==============================================================================
# ASSET 5: HIGHWAY OVERPASS VIADUCT T-PIER - street_overpass_pillar.glb (~4K-6K)
# ==============================================================================
def build_street_overpass_pillar():
    """
    Detailed Beveled Concrete Highway Viaduct T-Pier (~9.0m tall x 9.6m cap span, ~4.2K-5.8K tris):
      - Heavy beveled concrete crash base / Jersey plinth w/ steel corner crash guards & expansion seams
      - Chamfered fluted reinforced-concrete pier column w/ formwork pour-joint reveals & tie holes
      - Sweeping haunched chamfered hammerhead T-cap w/ edge coping & seismic shear key
      - 4 detailed elastomeric/steel bridge bearing pad assemblies w/ anchor bolts & sole plates
      - External galvanized steel drainage downspout pipe curving cleanly from cap catch-basin down
        the pier shaft w/ 6 bolted clamping brackets & concrete splash drain at base!
    Materials:
      concrete_urban, steel_pipe
    """
    mat_conc = get_or_create_material(
        "concrete_urban",
        base_color=(0.35, 0.345, 0.33, 1.0),
        metallic=0.0,
        roughness=0.88,
        specular=0.28,
    )
    mat_steel = get_or_create_material(
        "steel_pipe",
        base_color=(0.28, 0.31, 0.35, 1.0),
        metallic=0.88,
        roughness=0.36,
    )

    bm = bmesh.new()

    # 1. Heavy Concrete Crash Base / Flared Jersey Plinth (Z = 0.0 .. 1.35m!)
    # Lower footing slab flush at Z=0
    add_beveled_box(bm, (0.0, 0.0, 0.16), (3.10, 2.70, 0.32), bevel_w=0.045, bevel_segs=2, mat_idx=0)
    # Tapered octagonal-chamfered crash barrier plinth lofted from Z=0.30 to Z=1.35!
    base_frames = compute_parallel_frames([
        Vector((0, 0, 0.30)),
        Vector((0, 0, 0.56)),
        Vector((0, 0, 1.24)),
        Vector((0, 0, 1.38)),
    ], initial_up=Vector((1, 0, 0)))

    def chamfer_rect(hx, hy, ch):
        return [
            (-hx + ch, -hy), (hx - ch, -hy),
            (hx, -hy + ch), (hx, hy - ch),
            (hx - ch, hy), (-hx + ch, hy),
            (-hx, hy - ch), (-hx, -hy + ch),
        ]

    def plinth_prof(u):
        # Batter narrows smoothly from base (1.42x1.22) up to collar (1.06x0.94)
        hx = lerp(1.42, 1.06, u ** 0.78)
        hy = lerp(1.22, 0.94, u ** 0.78)
        ch = lerp(0.28, 0.22, u)
        return chamfer_rect(hx, hy, ch)

    add_loft_tube(bm, base_frames, plinth_prof, mat_idx=0, cap_start=False, cap_end=True, smooth_ring=False, v_scale=1.5)

    # Heavy bolted steel corner crash bumper plates around plinth corners (mat 1 = steel_pipe)
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_beveled_box(
                bm,
                (sx * 1.18, sy * 1.00, 0.74),
                (0.24, 0.045, 0.72),
                bevel_w=0.008,
                mat_idx=1,
                rot_euler=(0, 0, math.radians(-sx * sy * 45.0)),
            )

    # 2. Chamfered Fluted Concrete Pier Shaft w/ Formwork Pour-Joint Reveals (Z = 1.35 .. 6.75m!)
    # 5 poured concrete lifts separated by crisp recessed horizontal reveal bands!
    z_lifts = [1.35, 2.42, 3.50, 4.58, 5.66, 6.75]
    for li in range(len(z_lifts) - 1):
        z0 = z_lifts[li]
        z1 = z_lifts[li + 1]
        # Main concrete pour block (chamfered octagonal section w/ architectural recessed side flutes!)
        shaft_frames = compute_parallel_frames([
            Vector((0, 0, z0)),
            Vector((0, 0, z0 + 0.04)),
            Vector((0, 0, z1 - 0.04)),
            Vector((0, 0, z1)),
        ], initial_up=Vector((1, 0, 0)))

        def shaft_prof(u, lift_i=li):
            # Subtle upward taper + crisp reveal groove at top/bottom of each concrete pour lift!
            t_glob = (lift_i + u) / (len(z_lifts) - 1)
            inset = 0.032 if (u < 0.05 or u > 0.95) else 0.0
            hx = lerp(0.98, 1.04, t_glob) - inset
            hy = lerp(0.86, 0.90, t_glob) - inset
            ch = 0.22
            # Add architectural recessed vertical rib flute along front/back faces!
            return [
                (-hx + ch, -hy), (-0.36, -hy), (-0.30, -hy + 0.05), (0.30, -hy + 0.05), (0.36, -hy), (hx - ch, -hy),
                (hx, -hy + ch), (hx, hy - ch),
                (hx - ch, hy), (0.36, hy), (0.30, hy - 0.05), (-0.30, hy - 0.05), (-0.36, hy), (-hx + ch, hy),
                (-hx, hy - ch), (-hx, -hy + ch),
            ]

        add_loft_tube(bm, shaft_frames, shaft_prof, mat_idx=0, cap_start=False, cap_end=(li == len(z_lifts) - 2), smooth_ring=False, v_scale=1.0)

    # 3. Sweeping Cantilevered Chamfered Hammerhead T-Cap (Span X in [-4.80, +4.80], Z = 6.50 .. 8.70m!)
    # Lofted continuously along X from -4.80m left wingtip through central pier crown to +4.80m right wingtip!
    cap_xs = [-4.80, -4.65, -3.60, -2.10, -1.15, 0.0, 1.15, 2.10, 3.60, 4.65, 4.80]
    cap_pts = [Vector((x, 0.0, 7.60)) for x in cap_xs]
    cap_frames = compute_parallel_frames(cap_pts, initial_up=Vector((0, 0, 1)))

    def cap_prof(u):
        x = lerp(-4.80, 4.80, u)
        ax = abs(x)
        # Dramatic curved haunch underside: deep 2.15m over pier shaft -> sleek 0.98m cantilever tip!
        if ax <= 1.15:
            z_bot = 6.55 - 7.60
        else:
            t_h = clamp((ax - 1.15) / (4.80 - 1.15), 0.0, 1.0)
            z_bot = lerp(6.55, 7.72, t_h ** 0.72) - 7.60
        z_top = 8.68 - 7.60
        # Slight chamfer at very wingtips
        tip_in = 0.06 if ax > 4.70 else 0.0
        hy = 1.04 - tip_in
        ch = 0.14
        # Cross-section in (right=-Y, up=+Z) plane!
        return [
            (-hy + ch, z_bot + tip_in),
            (hy - ch, z_bot + tip_in),
            (hy, z_bot + ch + tip_in),
            (hy, z_top - ch - tip_in),
            (hy - ch, z_top - tip_in),
            (-hy + ch, z_top - tip_in),
            (-hy, z_top - ch - tip_in),
            (-hy, z_bot + ch + tip_in),
        ]

    add_loft_tube(bm, cap_frames, cap_prof, mat_idx=0, cap_start=True, cap_end=True, smooth_ring=False, v_scale=4.0)

    # Top horizontal coping drip-edge molding along hammerhead cap + central seismic shear key!
    add_beveled_box(bm, (0.0, 0.0, 8.70), (9.68, 2.14, 0.12), bevel_w=0.03, bevel_segs=2, mat_idx=0)
    add_beveled_box(bm, (0.0, 0.0, 8.92), (0.86, 1.66, 0.36), bevel_w=0.04, bevel_segs=2, mat_idx=0)

    # 4. 4 Detailed Bridge Elastomeric/Steel Bearing Pad Pedestals on Cap Deck (Z = 8.76 .. 9.08m!)
    for bx in (-3.65, -1.55, 1.55, 3.65):
        # Concrete bearing plinth pedestal
        add_beveled_box(bm, (bx, 0.0, 8.81), (0.92, 1.12, 0.14), bevel_w=0.02, mat_idx=0)
        # Bottom steel masonry anchor plate + 4 corner anchor bolt heads!
        add_beveled_box(bm, (bx, 0.0, 8.90), (0.76, 0.88, 0.045), bevel_w=0.008, mat_idx=1)
        for sx in (-0.30, 0.30):
            for sy in (-0.36, 0.36):
                add_cylinder_strut(bm, (bx + sx, sy, 8.92), (bx + sx, sy, 8.965), 0.022, 0.022, segs=6, mat_idx=1)
        # Laminated elastomeric neoprene pad stack + top steel rocker sole plate!
        for ly in range(3):
            add_beveled_box(bm, (bx, 0.0, 8.95 + ly * 0.035), (0.58, 0.68, 0.026), bevel_w=0.006, mat_idx=1)
        add_beveled_box(bm, (bx, 0.0, 9.065), (0.66, 0.76, 0.038), bevel_w=0.008, mat_idx=1)

    # 5. External Galvanized Steel Drainage Downspout Pipe w/ Flanged Elbows, Clamps & Splash Drain!
    # Runs from deck catch-basin under right cantilever (x=+2.4), sweeps under haunch, drops vertically
    # down the +X face of the pier shaft, curves out at crash base into concrete drain apron!
    pipe_pts = [
        Vector((2.55, 0.42, 8.66)),
        Vector((2.55, 0.42, 7.45)),
        Vector((2.40, 0.42, 7.12)),
        Vector((1.36, 0.42, 6.42)),
        Vector((1.16, 0.42, 6.08)),
        Vector((1.16, 0.42, 1.48)),
        Vector((1.30, 0.42, 1.24)),
        Vector((1.52, 0.42, 0.96)),
        Vector((1.52, 0.42, 0.32)),
        Vector((1.76, 0.42, 0.16)),
    ]
    add_tube_curve(bm, pipe_pts, 0.105, segs=12, mat_idx=1, cap_start=True, cap_end=False)
    # Catch-basin hopper funnel box under cap + concrete splash drain chute at ground!
    add_beveled_box(bm, (2.55, 0.42, 7.62), (0.34, 0.34, 0.28), bevel_w=0.02, mat_idx=1)
    add_beveled_box(bm, (1.88, 0.42, 0.08), (0.64, 0.56, 0.16), bevel_w=0.025, mat_idx=0)
    # 6 Heavy Bolted Steel Pipe-Clamp Brackets + Bolted Pipe Flanges anchoring downspout to pier shaft!
    for zc in (1.95, 2.95, 3.95, 4.95, 5.90):
        add_cylinder_strut(bm, (1.16, 0.42, zc - 0.045), (1.16, 0.42, zc + 0.045), 0.126, 0.126, segs=12, mat_idx=1)
        add_beveled_box(bm, (1.05, 0.42, zc), (0.20, 0.32, 0.095), bevel_w=0.012, mat_idx=1)
        for sy_b in (-0.11, 0.11):
            add_cylinder_strut(bm, (1.12, 0.42 + sy_b, zc), (1.18, 0.42 + sy_b, zc), 0.018, 0.018, segs=6, mat_idx=1)
    # Bolted flanged pipe couplings at bends + cap-underside pipe hanger strap
    add_cylinder_strut(bm, (1.88, 0.42, 6.76), (1.88, 0.42, 7.12), 0.026, 0.026, segs=8, mat_idx=1)
    add_cylinder_strut(bm, (2.55, 0.42, 7.42), (2.55, 0.42, 7.52), 0.142, 0.142, segs=12, mat_idx=1)
    # Heavy Steel Crash-Guard Collar & Formwork Tie-Rod Inserts on Shaft & Cap for authentic viaduct grit!
    for sx in (-1, 1):
        for sy in (-1, 1):
            # Heavy steel base guard bollards protecting crash plinth corners
            add_cylinder_strut(bm, (sx * 1.44, sy * 1.24, 0.0), (sx * 1.44, sy * 1.24, 0.88), 0.072, 0.068, segs=10, mat_idx=1)
            add_cylinder_strut(bm, (sx * 1.44, sy * 1.24, 0.88), (sx * 1.44, sy * 1.24, 0.94), 0.068, 0.030, segs=10, mat_idx=1)
        # End-cap seismic shear stop cheek blocks at outer wingtips!
        add_beveled_box(bm, (sx * 4.52, 0.0, 8.90), (0.42, 1.88, 0.32), bevel_w=0.035, bevel_segs=2, mat_idx=0)
    # Architectural formwork tie-rod bolt recesses along front & back of pier shaft & hammerhead cap!
    for zt in (1.88, 2.96, 4.04, 5.12, 6.20):
        for sx in (-0.56, 0.56):
            for sy in (-1, 1):
                add_cylinder_strut(bm, (sx, sy * 0.85, zt), (sx, sy * 0.90, zt), 0.034, 0.034, segs=8, mat_idx=1)
    for xh in (-3.6, -2.4, -1.2, 0.0, 1.2, 2.4, 3.6):
        for sy in (-1, 1):
            add_cylinder_strut(bm, (xh, sy * 1.00, 8.18), (xh, sy * 1.06, 8.18), 0.038, 0.038, segs=8, mat_idx=1)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mark_sharp_by_angle(bm, angle_deg=38.0)
    obj = create_mesh_object("StreetOverpassPillar", bm, [mat_conc, mat_steel])
    ensure_box_uvs_on_object(obj, scale=0.22, preserve_existing=True)
    apply_weighted_normals(obj, keep_sharp=True, weight=50)
    return [obj]


# ==============================================================================
# ASSET 6: 40FT ISO SHIPPING CONTAINER - shipping_container.glb (~3.5K-5K tris)
# ==============================================================================
def build_shipping_container():
    """
    Authentic 40ft ISO Corrugated Ribbed Steel Shipping Container (12.19m x 2.44m x 2.59m, ~4.0K-4.9K tris):
      - Length = 12.19m (Blender Y in [-6.095, +6.095], cargo doors facing -Y -> glTF +Z!)
      - Width  = 2.44m  (X in [-1.22, +1.22]), Height = 2.59m (Z in [0.0, 2.59], flush at Y=0!)
      - True 3D trapezoidal corrugated steel ribs on both long sides, roof panel, and blind front wall
      - Heavy beveled perimeter steel frame rails, corner posts, bottom forklift pockets & cross-members
      - 8 authentic ISO steel corner castings w/ recessed twist-lock openings
      - Recessed double rear cargo doors w/ perimeter gasket channel, horizontal ribs,
        4 full-height vertical steel cam-locking bars, cam keepers, guide brackets, handles & 8 hinges!
    Materials:
      container_paint, container_steel
    """
    mat_paint = get_or_create_material(
        "container_paint",
        base_color=(0.56, 0.145, 0.085, 1.0),  # Industrial maritime oxide-rust red!
        metallic=0.32,
        roughness=0.58,
    )
    mat_steel = get_or_create_material(
        "container_steel",
        base_color=(0.44, 0.46, 0.49, 1.0),  # Galvanized steel locking bars & ISO castings!
        metallic=0.88,
        roughness=0.34,
    )

    bm = bmesh.new()

    L = 12.19
    W = 2.44
    H = 2.59
    hL = L * 0.5
    hW = W * 0.5

    # Helper to build a true 3D trapezoidal corrugated sheet steel panel!
    def add_corrugated_panel(u_min, u_max, v_min, v_max, n_ribs, depth, plane_axis, plane_pos, flip_normal=False, mat_idx=0):
        """
        Generates a manifold corrugated steel sheet with crisp trapezoidal ribs:
          plane_axis = 'X' (side walls: u=Y, v=Z, normal along +-X)
                     = 'Z' (roof panel: u=Y, v=X, normal along +Z)
                     = 'Y' (front blind end wall: u=X, v=Z, normal along +Y)
        """
        # Build profile points along u: 4 pts per trapezoidal rib (valley_r, crest_l, crest_r, valley_l)
        span = u_max - u_min
        pitch = span / n_ribs
        u_pts = [u_min]
        d_pts = [0.0]
        for r in range(n_ribs):
            u0 = u_min + r * pitch
            u_pts.extend([
                u0 + pitch * 0.16,
                u0 + pitch * 0.30,
                u0 + pitch * 0.70,
                u0 + pitch * 0.84,
            ])
            d_pts.extend([0.0, depth, depth, 0.0])
        u_pts.append(u_max)
        d_pts.append(0.0)

        sign = -1.0 if flip_normal else 1.0

        def make_pt(uu, vv, dd):
            if plane_axis == "X":
                return Vector((plane_pos + sign * dd, uu, vv))
            elif plane_axis == "Z":
                return Vector((vv, uu, plane_pos + sign * dd))
            else:  # 'Y'
                return Vector((uu, plane_pos + sign * dd, vv))

        row0 = [bm.verts.new(make_pt(u, v_min, d)) for u, d in zip(u_pts, d_pts)]
        row1 = [bm.verts.new(make_pt(u, v_max, d)) for u, d in zip(u_pts, d_pts)]
        uv_layer = bm.loops.layers.uv.verify()
        n_p = len(u_pts)
        for i in range(n_p - 1):
            quad = (row0[i], row0[i + 1], row1[i + 1], row1[i])
            if flip_normal:
                quad = (row0[i + 1], row0[i], row1[i], row1[i + 1])
            f = bm.faces.new(quad)
            f.material_index = mat_idx
            f.smooth = False
            ua = (u_pts[i] - u_min) / max(1e-5, span) * 4.0
            ub = (u_pts[i + 1] - u_min) / max(1e-5, span) * 4.0
            for l, uv in zip(f.loops, ((ua, 0.0), (ub, 0.0), (ub, 1.0), (ua, 1.0))):
                l[uv_layer].uv = uv

    # 1. Heavy Beveled Perimeter Steel Frame Rails, Corner Posts & Underside Base Chassis!
    # 4 Longitudinal corner rails (top & bottom left/right!)
    for sx in (-1, 1):
        # Top side header rail
        add_beveled_box(bm, (sx * (hW - 0.065), 0.0, H - 0.075), (0.13, L - 0.32, 0.15), bevel_w=0.014, mat_idx=0)
        # Bottom heavy side sill rail (lifted 0.01m above Z=0; ISO castings rest flush at Z=0!)
        add_beveled_box(bm, (sx * (hW - 0.075), 0.0, 0.095), (0.15, L - 0.32, 0.17), bevel_w=0.014, mat_idx=0)
        # Recessed forklift pocket collars along lower rail!
        for fy in (-1.02, 1.02):
            add_beveled_box(bm, (sx * (hW - 0.025), fy, 0.085), (0.06, 0.38, 0.115), bevel_w=0.008, mat_idx=1)

    # 4 Heavy Vertical Corner Posts
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_beveled_box(bm, (sx * (hW - 0.085), sy * (hL - 0.090), H * 0.5), (0.17, 0.18, H - 0.34), bevel_w=0.016, mat_idx=0)

    # Front & Rear Top/Bottom End Header/Sill Beams
    for sy in (-1, 1):
        add_beveled_box(bm, (0.0, sy * (hL - 0.085), H - 0.085), (W - 0.32, 0.17, 0.17), bevel_w=0.014, mat_idx=0)
        add_beveled_box(bm, (0.0, sy * (hL - 0.085), 0.095), (W - 0.32, 0.17, 0.17), bevel_w=0.014, mat_idx=0)

    # Underside steel floor deck + cross-member rails
    add_beveled_box(bm, (0.0, 0.0, 0.10), (W - 0.24, L - 0.32, 0.08), bevel_w=0.01, mat_idx=0)

    # 2. 8 Authentic ISO Steel Corner Castings w/ Recessed Twist-Lock Holes (mat 1 = container_steel!)
    # Bottom castings touch exact Z = 0.000! Top castings reach exact Z = 2.590!
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz_bot in (0.0, H - 0.18):
                cx = sx * (hW - 0.088)
                cy = sy * (hL - 0.092)
                cz = sz_bot + 0.090
                add_beveled_box(bm, (cx, cy, cz), (0.176, 0.184, 0.180), bevel_w=0.014, mat_idx=1)
                # Recessed twist-lock oval pocket accent on outer faces
                add_beveled_box(bm, (cx + sx * 0.086, cy, cz), (0.012, 0.095, 0.052), bevel_w=0.004, mat_idx=0)
                add_beveled_box(bm, (cx, cy + sy * 0.090, cz), (0.095, 0.012, 0.052), bevel_w=0.004, mat_idx=0)

    # 3. Real 3D Trapezoidal Corrugated Ribbed Steel Walls & Roof (mat 0 = container_paint!)
    # Both 12m long side walls (28 crisp vertical ribs per side!)
    add_corrugated_panel(-hL + 0.18, hL - 0.18, 0.17, H - 0.15, n_ribs=28, depth=0.042, plane_axis="X", plane_pos=hW - 0.052, flip_normal=False, mat_idx=0)
    add_corrugated_panel(-hL + 0.18, hL - 0.18, 0.17, H - 0.15, n_ribs=28, depth=0.042, plane_axis="X", plane_pos=-(hW - 0.052), flip_normal=True, mat_idx=0)
    # Corrugated roof panel (26 transverse roof ribs!)
    add_corrugated_panel(-hL + 0.18, hL - 0.18, -(hW - 0.12), hW - 0.12, n_ribs=26, depth=0.030, plane_axis="Z", plane_pos=H - 0.055, flip_normal=False, mat_idx=0)
    # Corrugated blind front end wall (+Y face, 8 vertical ribs!)
    add_corrugated_panel(-(hW - 0.16), hW - 0.16, 0.17, H - 0.15, n_ribs=8, depth=0.040, plane_axis="Y", plane_pos=hL - 0.065, flip_normal=False, mat_idx=0)

    # 4. Recessed Double Rear Cargo Doors (-Y face -> glTF +Z!) + 4 Vertical Steel Locking Bars!
    y_door = -hL + 0.095
    # Dark recessed perimeter rubber gasket frame backing
    add_beveled_box(bm, (0.0, y_door + 0.03, H * 0.5), (W - 0.30, 0.04, H - 0.32), bevel_w=0.008, mat_idx=1)

    # Left & Right recessed cargo door leaves (split down X=0 with crisp vertical center seam!)
    for sx in (-1, 1):
        dx = sx * 0.525
        add_beveled_box(bm, (dx, y_door, H * 0.5), (1.02, 0.055, H - 0.36), bevel_w=0.012, mat_idx=0)
        # 5 horizontal pressed door stiffener corrugations per leaf!
        for k in range(5):
            zr = lerp(0.46, 2.12, k / 4.0)
            add_beveled_box(bm, (dx, y_door - 0.032, zr), (0.86, 0.024, 0.145), bevel_w=0.008, mat_idx=0)
        # 4 heavy door hinge pins & leaf straps along outer corner post!
        for zh in (0.42, 0.98, 1.60, 2.16):
            add_beveled_box(bm, (sx * 1.04, y_door - 0.038, zh), (0.14, 0.034, 0.055), bevel_w=0.005, mat_idx=1)
            add_cylinder_strut(bm, (sx * 1.11, y_door - 0.055, zh - 0.045), (sx * 1.11, y_door - 0.055, zh + 0.045), 0.016, 0.016, segs=6, mat_idx=1)

    # 4 Full-Height Vertical Steel Cam-Locking Rods + Cam Keepers + Guide Brackets + Handles (mat 1)!
    for rx in (-0.82, -0.26, 0.26, 0.82):
        y_rod = y_door - 0.068
        # Vertical steel locking pipe rod
        add_cylinder_strut(bm, (rx, y_rod, 0.13), (rx, y_rod, H - 0.13), 0.018, 0.018, segs=8, mat_idx=1)
        # Top & bottom forged locking cams & header keeper pockets!
        for z_cam in (0.14, H - 0.14):
            add_beveled_box(bm, (rx, y_rod + 0.015, z_cam), (0.095, 0.070, 0.085), bevel_w=0.006, mat_idx=1)
        # 3 intermediate rod clamping guide brackets bolted to door face!
        for zg in (0.62, 1.32, 2.02):
            add_beveled_box(bm, (rx, y_rod + 0.024, zg), (0.075, 0.052, 0.048), bevel_w=0.005, mat_idx=1)
        # Hinged lever handle + padlock retainer latch at waist height (~1.18m)!
        h_dir = -1.0 if rx < 0 else 1.0
        add_beveled_box(bm, (rx + h_dir * 0.13, y_rod - 0.016, 1.18), (0.28, 0.022, 0.044), bevel_w=0.004, mat_idx=1)
        add_beveled_box(bm, (rx + h_dir * 0.22, y_rod + 0.018, 1.18), (0.065, 0.055, 0.075), bevel_w=0.005, mat_idx=1)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mark_sharp_by_angle(bm, angle_deg=35.0)
    obj = create_mesh_object("ShippingContainer40ft", bm, [mat_paint, mat_steel])
    ensure_box_uvs_on_object(obj, scale=0.25, preserve_existing=True)
    apply_weighted_normals(obj, keep_sharp=True, weight=50)
    return [obj]


# ==============================================================================
# STUDIO CONTACT SHEET RENDERER (1800x1000 CYCLES 32spp + OIDN + METAL GPU)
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
    "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
    "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
    ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
    " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
}


def draw_text(img_rgba, text, x0, y0, scale=2, color=(0.95, 0.96, 0.98, 1.0)):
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


def enhance_preview_materials_for_cycles():
    """
    Preview-only Cycles polish applied AFTER re-importing exported GLBs:
      - Procedural pine-needle feathery alpha silhouette on spruce_bough_cards (using [0,1] UV!)
      - Crisp translucent automotive tinted glass on car_glass / sled_windshield so interior rollcage shows!
    Exported GLB files remain 100% pure clean glTF 2.0 PBR!
    """
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        nt = mat.node_tree
        bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf is None:
            continue
        mname = mat.name.split(".")[0]

        if mname in ("car_glass", "sled_windshield"):
            bsdf.inputs["Base Color"].default_value = (0.04, 0.06, 0.08, 1.0)
            bsdf.inputs["Roughness"].default_value = 0.04
            bsdf.inputs["Alpha"].default_value = 0.42
            if "Coat Weight" in bsdf.inputs:
                bsdf.inputs["Coat Weight"].default_value = 1.0

        elif mname == "spruce_bough_cards":
            # Procedural feathered spruce needle spray alpha mask driven directly by exact [0,1] UV!
            nt.nodes.clear()
            out = nt.nodes.new("ShaderNodeOutputMaterial")
            bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
            uv = nt.nodes.new("ShaderNodeTexCoord")
            sep = nt.nodes.new("ShaderNodeSeparateXYZ")
            nt.links.new(uv.outputs["UV"], sep.inputs["Vector"])

            # Distance from central needle twig spine |u - 0.5| modulated by needle wave + tip taper
            sub_u = nt.nodes.new("ShaderNodeMath"); sub_u.operation = "SUBTRACT"
            sub_u.inputs[1].default_value = 0.5
            nt.links.new(sep.outputs["X"], sub_u.inputs[0])
            abs_u = nt.nodes.new("ShaderNodeMath"); abs_u.operation = "ABSOLUTE"
            nt.links.new(sub_u.outputs[0], abs_u.inputs[0])

            # Feathered pine needle serration along V (sin(v * 68) + noise)
            noise_n = nt.nodes.new("ShaderNodeTexNoise")
            noise_n.inputs["Scale"].default_value = 26.0
            noise_n.inputs["Detail"].default_value = 4.0
            nt.links.new(uv.outputs["UV"], noise_n.inputs["Vector"])

            # Tapered bough width envelope: max_w(v) = 0.48 * sin(v * pi)^0.55
            mul_pi = nt.nodes.new("ShaderNodeMath"); mul_pi.operation = "MULTIPLY"
            mul_pi.inputs[1].default_value = 3.14159
            nt.links.new(sep.outputs["Y"], mul_pi.inputs[0])
            sin_v = nt.nodes.new("ShaderNodeMath"); sin_v.operation = "SINE"
            nt.links.new(mul_pi.outputs[0], sin_v.inputs[0])
            env_w = nt.nodes.new("ShaderNodeMath"); env_w.operation = "MULTIPLY"
            env_w.inputs[1].default_value = 0.42
            nt.links.new(sin_v.outputs[0], env_w.inputs[0])

            n_mod = nt.nodes.new("ShaderNodeMath"); n_mod.operation = "MULTIPLY"
            n_mod.inputs[1].default_value = 0.20
            nt.links.new(noise_n.outputs["Fac"], n_mod.inputs[0])
            env_jit = nt.nodes.new("ShaderNodeMath"); env_jit.operation = "ADD"
            nt.links.new(env_w.outputs[0], env_jit.inputs[0])
            nt.links.new(n_mod.outputs[0], env_jit.inputs[1])

            alpha_cmp = nt.nodes.new("ShaderNodeMath"); alpha_cmp.operation = "LESS_THAN"
            nt.links.new(abs_u.outputs[0], alpha_cmp.inputs[0])
            nt.links.new(env_jit.outputs[0], alpha_cmp.inputs[1])

            # Rich evergreen alpine spruce needle color variation (dark blue-spruce -> sunlit pine green)
            mix_c = nt.nodes.new("ShaderNodeMix"); mix_c.data_type = "RGBA"
            mix_c.inputs[6].default_value = (0.045, 0.135, 0.082, 1.0)
            mix_c.inputs[7].default_value = (0.125, 0.245, 0.135, 1.0)
            nt.links.new(noise_n.outputs["Fac"], mix_c.inputs[0])
            nt.links.new(mix_c.outputs[2], bsdf.inputs["Base Color"])
            bsdf.inputs["Roughness"].default_value = 0.56
            nt.links.new(alpha_cmp.outputs[0], bsdf.inputs["Alpha"])
            nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])


def setup_automotive_studio_cycles(tile_w=450, tile_h=500, samples=32, scale_env=1.0):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 4
    scene.cycles.transparent_max_bounces = 12

    # Prefer Apple Silicon Metal GPU, clean CPU fallback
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
    scene.view_settings.exposure = 0.18

    # Automotive dark-slate gradient studio cyclorama world
    world = bpy.data.worlds.new("AutoStudioWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 0.55
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.045, 0.052, 0.068, 1.0)
    ramp.color_ramp.elements[1].position = 0.65
    ramp.color_ramp.elements[1].color = (0.14, 0.17, 0.23, 1.0)
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Satin automotive showroom studio floor (subtle soft reflection of tires/bodywork!)
    bpy.ops.mesh.primitive_circle_add(vertices=64, radius=120.0, fill_type="NGON", location=(0, 0, -0.002))
    floor = bpy.context.active_object
    floor.name = "StudioFloor"
    f_mat = get_or_create_material(
        "studio_floor",
        base_color=(0.075, 0.082, 0.098, 1.0),
        metallic=0.05,
        roughness=0.38,
        specular=0.45,
    )
    floor.data.materials.append(f_mat)

    # Automotive Studio Softbox Strip Lighting (reveals true smooth Sub-D reflections!)
    def add_area(name, loc, target, energy, size_x, size_y, color=(1.0, 1.0, 1.0)):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.shape = "RECTANGLE"
        ld.size = size_x * scale_env
        ld.size_y = size_y * scale_env
        ld.energy = energy * (scale_env ** 2)
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        lo.location = Vector(loc) * scale_env
        d = Vector(target) * scale_env - lo.location
        lo.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(lo)
        return lo

    # Overhead long automotive strip softbox (casts signature smooth gradient highlight band down hood & roof!)
    add_area("OverheadSoftbox", (0.2, 0.0, 5.2), (0.0, 0.0, 0.7), 390.0, 2.8, 6.8, (0.98, 0.99, 1.0))
    # Warm 3/4 Key Softbox
    add_area("KeySoftbox", (5.2, 4.4, 3.2), (0.0, 0.0, 0.7), 540.0, 3.4, 2.5, (1.0, 0.94, 0.86))
    # Cool Sky Fill Softbox
    add_area("FillSoftbox", (-5.8, -3.5, 2.8), (0.0, 0.0, 0.7), 350.0, 4.0, 2.5, (0.72, 0.84, 1.0))
    # Crisp Back/Rim Strip Light
    add_area("RimSoftbox", (-3.2, 5.2, 2.6), (0.0, 0.0, 0.7), 340.0, 3.6, 1.4, (1.0, 0.88, 0.74))

    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.lens = 50.0
    cam_data.clip_start = 0.05
    cam_data.clip_end = 500.0
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return cam_obj


def point_camera(cam_obj, cam_pos, target, lens=50.0):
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
    return np.flipud(arr).copy()


def render_contact_sheet(asset_reports, samples=32):
    """
    Render 4x2 = 8 studio tiles (1800x1000) directly from the EXPORTED GLB files!
    Shows Front 3/4 AND Rear 3/4 of BOTH cars + Sport Snowmobile + Alpine Spruce + Pier + Container!
    """
    tile_w, tile_h = 450, 500
    tmp_tile = "/tmp/vehicles_studio_tile.png"

    # Reminder: Re-imported glTF Y-up -> Blender Z-up restores our exact Blender coordinates:
    #   Vehicle Forward = +Y, Vehicle Rear = -Y, Vehicle Right = +X, Vehicle Up = +Z!
    tile_specs = [
        # (filename, title, cam_pos_blender, target_blender, lens, env_scale)
        ("jdm_tuner_coupe.glb",        "1. JDM COUPE (FRONT 3/4)",    ( 4.85,  5.25, 1.68), (0.0,  0.02, 0.56), 50.0, 1.0),
        ("jdm_tuner_coupe.glb",        "2. JDM COUPE (REAR 3/4)",     (-4.85, -5.25, 1.72), (0.0, -0.02, 0.60), 50.0, 1.0),
        ("muscle_interceptor.glb",     "3. MUSCLE CAR (FRONT 3/4)",   ( 5.05,  5.45, 1.72), (0.0,  0.02, 0.60), 50.0, 1.0),
        ("muscle_interceptor.glb",     "4. MUSCLE CAR (REAR 3/4)",    (-5.05, -5.45, 1.75), (0.0, -0.02, 0.62), 50.0, 1.0),
        ("sport_snowmobile.glb",       "5. SPORT SNOWMOBILE",         ( 3.30,  3.55, 1.48), (0.0, -0.02, 0.52), 48.0, 0.85),
        ("alpine_spruce_snow.glb",     "6. ALPINE SPRUCE (11M)",      (10.80, 12.20, 6.40), (0.0,  0.00, 5.30), 38.0, 2.8),
        ("street_overpass_pillar.glb", "7. OVERPASS VIADUCT T-PIER",  ( 9.80, 14.20, 5.60), (0.2,  0.00, 4.50), 36.0, 2.8),
        ("shipping_container.glb",     "8. 40FT SHIPPING CONTAINER",  ( 8.20,-11.20, 3.60), (0.0, -0.60, 1.25), 36.0, 2.6),
    ]

    tri_lookup = {r["file"]: r["tris"] for r in asset_reports}
    canvas = np.zeros((tile_h * 2, tile_w * 4, 4), dtype=np.float32)
    canvas[:, :, 3] = 1.0

    for idx, (fname, title, cam_pos, target, lens, env_sc) in enumerate(tile_specs):
        fpath = os.path.join(OUT_MODELS_DIR, fname)
        if not os.path.exists(fpath):
            continue
        clear_scene()
        cam_obj = setup_automotive_studio_cycles(tile_w=tile_w, tile_h=tile_h, samples=samples, scale_env=env_sc)
        bpy.ops.import_scene.gltf(filepath=fpath)
        enhance_preview_materials_for_cycles()
        point_camera(cam_obj, cam_pos, target, lens=lens)

        tile_arr = render_tile_rgba(tmp_tile, tile_w=tile_w, tile_h=tile_h)
        tris = tri_lookup.get(fname, 0)
        sub_caption = f"{tris:,} TRIS  |  {fname.replace('.glb', '').upper()}"

        # Crisp dark translucent studio label bar
        tile_arr[tile_h - 46 : tile_h, :, :3] *= 0.22
        tile_arr[tile_h - 47 : tile_h - 46, :, :3] = (0.88, 0.36, 0.22)
        draw_text(tile_arr, title, 12, tile_h - 38, scale=2, color=(0.98, 0.96, 0.92, 1.0))
        draw_text(tile_arr, sub_caption, 12, tile_h - 17, scale=1, color=(0.94, 0.68, 0.42, 1.0))

        # Hairline panel border
        tile_arr[0:2, :, :3] = (0.18, 0.20, 0.26)
        tile_arr[:, 0:2, :3] = (0.18, 0.20, 0.26)

        row = idx // 4
        col = idx % 4
        canvas[row * tile_h : (row + 1) * tile_h, col * tile_w : (col + 1) * tile_w] = tile_arr

    out_img = bpy.data.images.new("VehiclesContactSheet", width=tile_w * 4, height=tile_h * 2, alpha=True)
    out_img.pixels.foreach_set(np.flipud(canvas).ravel())
    out_img.filepath_raw = SHEET_PATH
    out_img.file_format = "PNG"
    out_img.save()
    print(f"\n[CONTACT SHEET SAVED] {SHEET_PATH} ({tile_w * 4}x{tile_h * 2})")


# ==============================================================================
# MAIN PIPELINE EXECUTION
# ==============================================================================
def main():
    opts = parse_args()

    builders = [
        ("jdm",       "jdm_tuner_coupe.glb",        build_jdm_tuner_coupe,        ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"]),
        ("muscle",    "muscle_interceptor.glb",     build_muscle_interceptor,     ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"]),
        ("sled",      "sport_snowmobile.glb",       build_sport_snowmobile,       ["Handlebar_Steer", "Ski_L", "Ski_R"]),
        ("spruce",    "alpine_spruce_snow.glb",     build_alpine_spruce_snow,     []),
        ("pier",      "street_overpass_pillar.glb", build_street_overpass_pillar, []),
        ("container", "shipping_container.glb",     build_shipping_container,     []),
    ]

    reports = []
    if not opts["render_only"]:
        for key, filename, builder_fn, req_children in builders:
            if opts["only"] is not None and key not in opts["only"]:
                out_path = os.path.join(OUT_MODELS_DIR, filename)
                if os.path.exists(out_path):
                    reports.append(inspect_glb(out_path))
                continue

            clear_scene()
            objs = builder_fn()
            out_path = os.path.join(OUT_MODELS_DIR, filename)
            export_glb(objs, out_path)
            info = inspect_glb(out_path)
            reports.append(info)

            # Strict child node & Draco checks!
            if info["draco"]:
                raise RuntimeError(f"{filename} unexpectedly enabled Draco compression!")
            if not info["has_uv"]:
                raise RuntimeError(f"{filename} missing TEXCOORD_0 UVs!")
            for cn in req_children:
                if cn not in info["nodes"]:
                    raise RuntimeError(f"{filename} missing required child node '{cn}'! Found: {info['nodes']}")

            print(
                f"[EXPORTED] {info['file']:28s} | tris={info['tris']:6d} | "
                f"size={info['bytes']/1024:6.1f}KB | uv={info['has_uv']} | "
                f"size_m={info['size']} | min={info['bbox_min']} max={info['bbox_max']} | "
                f"mats={info['materials']} | nodes={info['nodes']}"
            )
    else:
        for _, filename, _, _ in builders:
            out_path = os.path.join(OUT_MODELS_DIR, filename)
            if os.path.exists(out_path):
                reports.append(inspect_glb(out_path))

    if not opts["no_render"]:
        render_contact_sheet(reports, samples=opts["samples"])

    clean_reports = [{k: v for k, v in r.items() if k != "gltf"} for r in reports]
    print("\n=== ASSET_SUMMARY_JSON ===")
    print(json.dumps(clean_reports, indent=2))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
