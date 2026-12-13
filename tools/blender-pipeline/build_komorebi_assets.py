#!/usr/bin/env python3
"""
Headless Blender 4.5 LTS Sculpting & Studio Contact-Sheet Pipeline
for KOMOREBI (Abandoned Kyoto Onsen & Shinto Courtyard) — bevelez-ai.

Run with:
  /Users/brandonvelez/Applications/Blender.app/Contents/MacOS/Blender \
      --background --python tools/blender-pipeline/build_komorebi_assets.py \
      -- [--only torii,maple,...] [--no-render] [--samples 32]
"""

import bpy
import bmesh
import math
import os
import sys
import json
import struct
import random
import tempfile
import numpy as np
from mathutils import Vector, Matrix, Euler, Quaternion, noise

# ---------------------------------------------------------------------------
# Paths & CLI Args
# ---------------------------------------------------------------------------
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_MODELS_DIR = os.path.join(REPO_ROOT, "assets", "komorebi-v2", "models")
OUT_SHEETS_DIR = (
    "/Users/brandonvelez/.gemini/antigravity/brain/"
    "daf184d4-7358-487f-a84f-b5ac49e6d1dd/screenshots_blender"
)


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


# ---------------------------------------------------------------------------
# Scene & Material Helpers (glTF-clean PBR + Cycles Preview Enhancements)
# ---------------------------------------------------------------------------
MAT_SPECS = {
    # Torii Gate
    "torii_vermilion": {
        "color": (0.64, 0.105, 0.048, 1.0),
        "roughness": 0.44,
        "metallic": 0.0,
        "double_sided": False,
        "preview_kind": "lacquer_wood",
    },
    "torii_dark_cap": {
        "color": (0.048, 0.044, 0.046, 1.0),
        "roughness": 0.42,
        "metallic": 0.05,
        "double_sided": False,
        "preview_kind": "dark_wood",
    },
    "torii_stone_base": {
        "color": (0.34, 0.33, 0.30, 1.0),
        "roughness": 0.86,
        "metallic": 0.0,
        "double_sided": False,
        "preview_kind": "granite",
    },
    "torii_bronze": {
        "color": (0.19, 0.16, 0.11, 1.0),
        "roughness": 0.36,
        "metallic": 0.86,
        "double_sided": False,
        "preview_kind": "bronze",
    },
    # Japanese Maple
    "maple_bark": {
        "color": (0.16, 0.135, 0.115, 1.0),
        "roughness": 0.84,
        "metallic": 0.0,
        "double_sided": False,
        "preview_kind": "bark",
    },
    "maple_foliage_cards": {
        "color": (0.68, 0.13, 0.045, 1.0),
        "roughness": 0.56,
        "metallic": 0.0,
        "double_sided": True,
        "preview_kind": "maple_leaf_card",
    },
    # Stone Lanterns
    "lantern_granite": {
        "color": (0.36, 0.35, 0.32, 1.0),
        "roughness": 0.88,
        "metallic": 0.0,
        "double_sided": False,
        "preview_kind": "granite",
    },
    "lantern_moss": {
        "color": (0.11, 0.21, 0.065, 1.0),
        "roughness": 0.94,
        "metallic": 0.0,
        "double_sided": False,
        "preview_kind": "moss",
    },
    "lantern_flame_core": {
        "color": (1.0, 0.68, 0.24, 1.0),
        "roughness": 0.25,
        "metallic": 0.0,
        "emission": (1.0, 0.54, 0.14, 1.0),
        "emission_strength": 6.0,
        "double_sided": False,
        "preview_kind": "flame",
    },
    # Kawara Roof Eave
    "kawara_tile": {
        "color": (0.135, 0.145, 0.165, 1.0),
        "roughness": 0.52,
        "metallic": 0.08,
        "double_sided": False,
        "preview_kind": "ceramic_tile",
    },
    "cedar_dark": {
        "color": (0.15, 0.098, 0.065, 1.0),
        "roughness": 0.72,
        "metallic": 0.0,
        "double_sided": False,
        "preview_kind": "cedar",
    },
    "roof_moss": {
        "color": (0.12, 0.22, 0.068, 1.0),
        "roughness": 0.94,
        "metallic": 0.0,
        "double_sided": False,
        "preview_kind": "moss",
    },
    # Onsen Props
    "hinoki_wood": {
        "color": (0.64, 0.45, 0.26, 1.0),
        "roughness": 0.55,
        "metallic": 0.0,
        "double_sided": False,
        "preview_kind": "hinoki",
    },
    "copper_band": {
        "color": (0.76, 0.37, 0.20, 1.0),
        "roughness": 0.30,
        "metallic": 0.92,
        "double_sided": False,
        "preview_kind": "copper",
    },
    "granite_wet": {
        "color": (0.21, 0.215, 0.205, 1.0),
        "roughness": 0.42,
        "metallic": 0.0,
        "double_sided": False,
        "preview_kind": "wet_granite",
    },
    "bamboo_aged": {
        "color": (0.42, 0.38, 0.20, 1.0),
        "roughness": 0.46,
        "metallic": 0.0,
        "double_sided": False,
        "preview_kind": "bamboo",
    },
    "hemp_rope": {
        "color": (0.095, 0.075, 0.055, 1.0),
        "roughness": 0.92,
        "metallic": 0.0,
        "double_sided": False,
        "preview_kind": "rope",
    },
    "washi_paper": {
        "color": (0.94, 0.85, 0.66, 1.0),
        "roughness": 0.72,
        "metallic": 0.0,
        "emission": (0.96, 0.64, 0.26, 1.0),
        "emission_strength": 1.15,
        "double_sided": True,
        "preview_kind": "washi_glow",
    },
    "lacquer_black": {
        "color": (0.032, 0.028, 0.028, 1.0),
        "roughness": 0.22,
        "metallic": 0.12,
        "double_sided": False,
        "preview_kind": "lacquer",
    },
    "koi_scales": {
        "color": (0.92, 0.34, 0.12, 1.0),
        "roughness": 0.24,
        "metallic": 0.04,
        "double_sided": True,
        "preview_kind": "koi_kohaku",
    },
    # Shoji Screen
    "cedar_frame": {
        "color": (0.28, 0.175, 0.105, 1.0),
        "roughness": 0.64,
        "metallic": 0.0,
        "double_sided": False,
        "preview_kind": "cedar",
    },
    "shoji_paper": {
        "color": (0.93, 0.89, 0.80, 1.0),
        "roughness": 0.78,
        "metallic": 0.0,
        "emission": (0.92, 0.82, 0.62, 1.0),
        "emission_strength": 0.22,
        "double_sided": True,
        "preview_kind": "shoji",
    },
}


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_or_create_material(name):
    mat = bpy.data.materials.get(name)
    if mat is not None:
        return mat
    spec = MAT_SPECS[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = not spec.get("double_sided", False)
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = spec["color"]
    bsdf.inputs["Roughness"].default_value = spec["roughness"]
    bsdf.inputs["Metallic"].default_value = spec["metallic"]
    if "emission" in spec:
        bsdf.inputs["Emission Color"].default_value = spec["emission"]
        bsdf.inputs["Emission Strength"].default_value = spec.get("emission_strength", 1.0)
    return mat


def enhance_materials_for_preview():
    """Attach rich procedural Cycles shaders AFTER .glb export so studio renders
    showcase micro-relief, granite speckle, hinoki grain, Kohaku koi markings,
    and 7-lobed palmate maple leaf alpha cutouts without polluting exported GLBs."""
    for mat in bpy.data.materials:
        spec = MAT_SPECS.get(mat.name)
        if not spec or not mat.use_nodes:
            continue
        kind = spec.get("preview_kind")
        nt = mat.node_tree
        nodes = nt.nodes
        links = nt.links
        bsdf = nodes.get("Principled BSDF")
        if bsdf is None:
            continue

        tex_coord = nodes.new("ShaderNodeTexCoord")

        if kind in ("granite", "wet_granite"):
            n1 = nodes.new("ShaderNodeTexNoise")
            n1.inputs["Scale"].default_value = 38.0
            n1.inputs["Detail"].default_value = 8.0
            n1.inputs["Roughness"].default_value = 0.72
            links.new(tex_coord.outputs["Object"], n1.inputs["Vector"])

            n2 = nodes.new("ShaderNodeTexNoise")
            n2.inputs["Scale"].default_value = 6.5
            n2.inputs["Detail"].default_value = 5.0
            links.new(tex_coord.outputs["Object"], n2.inputs["Vector"])

            mix_f = nodes.new("ShaderNodeMix")
            mix_f.data_type = "FLOAT"
            mix_f.inputs["Factor"].default_value = 0.45
            links.new(n1.outputs["Fac"], mix_f.inputs["A"])
            links.new(n2.outputs["Fac"], mix_f.inputs["B"])

            cr = nodes.new("ShaderNodeValToRGB")
            base = spec["color"]
            c_dark = (base[0] * 0.55, base[1] * 0.55, base[2] * 0.52, 1.0)
            c_light = (min(1.0, base[0] * 1.38), min(1.0, base[1] * 1.36), min(1.0, base[2] * 1.32), 1.0)
            cr.color_ramp.elements[0].position = 0.28
            cr.color_ramp.elements[0].color = c_dark
            cr.color_ramp.elements[1].position = 0.75
            cr.color_ramp.elements[1].color = c_light
            links.new(mix_f.outputs["Result"], cr.inputs["Fac"])
            links.new(cr.outputs["Color"], bsdf.inputs["Base Color"])

            bump = nodes.new("ShaderNodeBump")
            bump.inputs["Strength"].default_value = 0.24 if kind == "granite" else 0.18
            bump.inputs["Distance"].default_value = 0.008
            links.new(n1.outputs["Fac"], bump.inputs["Height"])
            links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

            if kind == "wet_granite":
                bsdf.inputs["Coat Weight"].default_value = 0.65
                bsdf.inputs["Coat Roughness"].default_value = 0.14

        elif kind in ("hinoki", "cedar", "dark_wood", "lacquer_wood", "bark", "bamboo"):
            mapping = nodes.new("ShaderNodeMapping")
            if kind == "bamboo":
                mapping.inputs["Scale"].default_value = (14.0, 14.0, 1.2)
            elif kind == "bark":
                mapping.inputs["Scale"].default_value = (6.0, 6.0, 1.8)
            elif kind == "hinoki":
                mapping.inputs["Scale"].default_value = (1.6, 1.6, 0.35)
            elif kind == "cedar":
                mapping.inputs["Scale"].default_value = (2.2, 2.2, 0.7)
            else:
                mapping.inputs["Scale"].default_value = (2.5, 8.0, 2.5)
            links.new(tex_coord.outputs["Object"], mapping.inputs["Vector"])

            wave = nodes.new("ShaderNodeTexWave")
            wave.wave_type = "BANDS"
            wave.bands_direction = "X" if kind in ("hinoki", "cedar") else "Z"
            wave.inputs["Scale"].default_value = 3.2 if kind in ("hinoki", "cedar") else (8.5 if kind == "bark" else 5.5)
            wave.inputs["Distortion"].default_value = 1.6 if kind in ("hinoki", "cedar", "bamboo") else 4.5
            wave.inputs["Detail"].default_value = 4.0
            links.new(mapping.outputs["Vector"], wave.inputs["Vector"])

            cr = nodes.new("ShaderNodeValToRGB")
            base = spec["color"]
            lo = 0.84 if kind in ("hinoki", "lacquer_wood") else (0.74 if kind == "cedar" else 0.62)
            hi = 1.12 if kind in ("hinoki", "lacquer_wood") else 1.18
            cr.color_ramp.elements[0].position = 0.2
            cr.color_ramp.elements[0].color = (base[0] * lo, base[1] * lo, base[2] * lo, 1.0)
            cr.color_ramp.elements[1].position = 0.85
            cr.color_ramp.elements[1].color = (min(1, base[0] * hi), min(1, base[1] * hi), min(1, base[2] * hi), 1.0)
            links.new(wave.outputs["Fac"], cr.inputs["Fac"])
            links.new(cr.outputs["Color"], bsdf.inputs["Base Color"])

            bump = nodes.new("ShaderNodeBump")
            bump.inputs["Strength"].default_value = 0.28 if kind == "bark" else (0.04 if kind in ("hinoki", "lacquer_wood") else 0.09)
            bump.inputs["Distance"].default_value = 0.004
            links.new(wave.outputs["Fac"], bump.inputs["Height"])
            links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

            if kind == "lacquer_wood":
                bsdf.inputs["Coat Weight"].default_value = 0.35
                bsdf.inputs["Coat Roughness"].default_value = 0.24

        elif kind in ("bronze", "copper", "ceramic_tile"):
            n1 = nodes.new("ShaderNodeTexNoise")
            n1.inputs["Scale"].default_value = 45.0 if kind == "copper" else 18.0
            n1.inputs["Detail"].default_value = 6.0
            links.new(tex_coord.outputs["Object"], n1.inputs["Vector"])

            cr = nodes.new("ShaderNodeValToRGB")
            base = spec["color"]
            cr.color_ramp.elements[0].position = 0.25
            cr.color_ramp.elements[0].color = (base[0] * 0.72, base[1] * 0.74, base[2] * 0.76, 1.0)
            cr.color_ramp.elements[1].position = 0.80
            cr.color_ramp.elements[1].color = (min(1, base[0] * 1.25), min(1, base[1] * 1.25), min(1, base[2] * 1.25), 1.0)
            links.new(n1.outputs["Fac"], cr.inputs["Fac"])
            links.new(cr.outputs["Color"], bsdf.inputs["Base Color"])

            bump = nodes.new("ShaderNodeBump")
            bump.inputs["Strength"].default_value = 0.14 if kind == "copper" else 0.09
            bump.inputs["Distance"].default_value = 0.004
            links.new(n1.outputs["Fac"], bump.inputs["Height"])
            links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

        elif kind == "moss":
            n1 = nodes.new("ShaderNodeTexNoise")
            n1.inputs["Scale"].default_value = 55.0
            n1.inputs["Detail"].default_value = 8.0
            links.new(tex_coord.outputs["Object"], n1.inputs["Vector"])
            cr = nodes.new("ShaderNodeValToRGB")
            cr.color_ramp.elements[0].position = 0.22
            cr.color_ramp.elements[0].color = (0.032, 0.075, 0.018, 1.0)
            cr.color_ramp.elements[1].position = 0.78
            cr.color_ramp.elements[1].color = (0.115, 0.195, 0.045, 1.0)
            links.new(n1.outputs["Fac"], cr.inputs["Fac"])
            links.new(cr.outputs["Color"], bsdf.inputs["Base Color"])
            bump = nodes.new("ShaderNodeBump")
            bump.inputs["Strength"].default_value = 0.38
            bump.inputs["Distance"].default_value = 0.006
            links.new(n1.outputs["Fac"], bump.inputs["Height"])
            links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

        elif kind == "koi_kohaku":
            # Authentic Kohaku/Sanke Nishikigoi: pearlescent ivory body with vivid vermilion dorsal patches & subtle sumi ink spots
            n_patch = nodes.new("ShaderNodeTexNoise")
            n_patch.inputs["Scale"].default_value = 4.2
            n_patch.inputs["Detail"].default_value = 3.0
            n_patch.inputs["Roughness"].default_value = 0.45
            links.new(tex_coord.outputs["Object"], n_patch.inputs["Vector"])

            cr = nodes.new("ShaderNodeValToRGB")
            cr.color_ramp.interpolation = "LINEAR"
            cr.color_ramp.elements[0].position = 0.44
            cr.color_ramp.elements[0].color = (0.95, 0.93, 0.88, 1.0)  # pearlescent shiro white
            cr.color_ramp.elements[1].position = 0.51
            cr.color_ramp.elements[1].color = (0.86, 0.14, 0.035, 1.0)  # vivid hi scarlet-orange
            e2 = cr.color_ramp.elements.new(0.76)
            e2.color = (0.04, 0.04, 0.05, 1.0)  # sumi black accents
            links.new(n_patch.outputs["Fac"], cr.inputs["Fac"])
            links.new(cr.outputs["Color"], bsdf.inputs["Base Color"])

            bsdf.inputs["Coat Weight"].default_value = 0.75
            bsdf.inputs["Coat Roughness"].default_value = 0.08

        elif kind == "maple_leaf_card":
            # Generate a crisp 512x512 procedural alpha-cutout Japanese Maple leaf cluster texture in memory
            # ONLY for the studio preview render so the contact sheet reveals vivid crimson/amber palmate foliage!
            img = _get_preview_maple_leaf_image()
            tex = nodes.new("ShaderNodeTexImage")
            tex.image = img
            links.new(tex_coord.outputs["UV"], tex.inputs["Vector"])

            # Vary rich autumn hue per card position (deep Kyoto crimson -> vermilion scarlet -> burnt amber)
            geom = nodes.new("ShaderNodeNewGeometry")
            n_col = nodes.new("ShaderNodeTexNoise")
            n_col.inputs["Scale"].default_value = 0.95
            links.new(geom.outputs["Position"], n_col.inputs["Vector"])

            cr = nodes.new("ShaderNodeValToRGB")
            cr.color_ramp.elements[0].position = 0.28
            cr.color_ramp.elements[0].color = (0.34, 0.015, 0.008, 1.0)  # deep Kyoto wine-crimson
            e_mid = cr.color_ramp.elements.new(0.55)
            e_mid.color = (0.64, 0.048, 0.010, 1.0)  # rich autumn scarlet
            cr.color_ramp.elements[1].position = 0.80
            cr.color_ramp.elements[1].color = (0.78, 0.22, 0.018, 1.0)  # glowing burnt maple amber
            links.new(n_col.outputs["Fac"], cr.inputs["Fac"])

            mix_col = nodes.new("ShaderNodeMix")
            mix_col.data_type = "RGBA"
            mix_col.blend_type = "MULTIPLY"
            mix_col.inputs["Factor"].default_value = 1.0
            links.new(tex.outputs["Color"], mix_col.inputs["A"])
            links.new(cr.outputs["Color"], mix_col.inputs["B"])

            links.new(mix_col.outputs["Result"], bsdf.inputs["Base Color"])
            links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
            bsdf.inputs["Subsurface Weight"].default_value = 0.08
            bsdf.inputs["Roughness"].default_value = 0.52
            bsdf.inputs["Specular IOR Level"].default_value = 0.28


def _get_preview_maple_leaf_image():
    name = "_preview_maple_spray_512"
    if name in bpy.data.images:
        return bpy.data.images[name]
    sz = 512
    yy, xx = np.mgrid[0:sz, 0:sz].astype(np.float32) / float(sz)
    rgba = np.zeros((sz, sz, 4), dtype=np.float32)

    def draw_palmate_leaf(cx, cy, scale, rot_rad, tint):
        dx = xx - cx
        dy = yy - cy
        c, s = math.cos(-rot_rad), math.sin(-rot_rad)
        lx = (dx * c - dy * s) / scale
        ly = (dx * s + dy * c) / scale
        r = np.sqrt(lx * lx + ly * ly) + 1e-6
        ang = np.arctan2(lx, ly)  # 0 is straight up (+Y)

        # 7-lobed Acer palmatum star profile (center lobe longest, 3 symmetric side lobes)
        lobe_angles = [0.0, 0.62, -0.62, 1.28, -1.28, 1.98, -1.98]
        lobe_lens = [1.00, 0.88, 0.88, 0.68, 0.68, 0.40, 0.40]
        lobe_widths = [0.16, 0.15, 0.15, 0.14, 0.14, 0.13, 0.13]

        max_r = np.full_like(r, 0.15)
        for la, ll, lw in zip(lobe_angles, lobe_lens, lobe_widths):
            da = np.abs(ang - la)
            da = np.minimum(da, 2 * math.pi - da)
            # Pointed serrated lanceolate lobe
            w_val = np.exp(-((da / lw) ** 1.75))
            # Delicate serration
            serr = 1.0 + 0.06 * np.sin(r * 42.0) * np.clip(r * 1.4, 0, 1)
            max_r = np.maximum(max_r, ll * w_val * serr)

        mask = (r < max_r) & (ly > -0.35)
        # Subtle central veins & edge brightening
        edge_t = np.clip(r / (max_r + 1e-5), 0.0, 1.0)
        shade = 0.72 + 0.35 * edge_t
        for ch in range(3):
            rgba[:, :, ch] = np.where(mask, np.clip(tint[ch] * shade, 0.0, 1.0), rgba[:, :, ch])
        rgba[:, :, 3] = np.where(mask, 1.0, rgba[:, :, 3])

    # Draw a lush natural spray of 7 overlapping 7-lobed Japanese maple leaves inside [0,1]^2
    leaves = [
        (0.50, 0.77, 0.26, 0.04, (0.98, 0.88, 0.80)),
        (0.24, 0.62, 0.24, -0.58, (0.92, 0.78, 0.68)),
        (0.76, 0.60, 0.24, 0.54, (0.95, 0.82, 0.72)),
        (0.49, 0.48, 0.25, -0.14, (0.96, 0.84, 0.74)),
        (0.25, 0.33, 0.22, -0.96, (0.84, 0.68, 0.58)),
        (0.74, 0.32, 0.22, 0.94, (0.88, 0.72, 0.62)),
        (0.50, 0.21, 0.21, 0.12, (0.80, 0.64, 0.54)),
    ]
    for cx, cy, sc, rot, tint in leaves:
        draw_palmate_leaf(cx, cy, sc, rot, tint)

    # Fine twig stem connecting leaves
    stem_mask = (np.abs(xx - 0.50) < 0.011) & (yy > 0.06) & (yy < 0.64)
    rgba[:, :, 0] = np.where(stem_mask & (rgba[:, :, 3] < 0.5), 0.32, rgba[:, :, 0])
    rgba[:, :, 1] = np.where(stem_mask & (rgba[:, :, 3] < 0.5), 0.16, rgba[:, :, 1])
    rgba[:, :, 2] = np.where(stem_mask & (rgba[:, :, 3] < 0.5), 0.10, rgba[:, :, 2])
    rgba[:, :, 3] = np.where(stem_mask, 1.0, rgba[:, :, 3])

    img = bpy.data.images.new(name, width=sz, height=sz, alpha=True)
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    return img


# ---------------------------------------------------------------------------
# Core BMesh Sculpting & Math Utilities
# ---------------------------------------------------------------------------
def bmesh_to_obj(name, bm, mat_name=None, smooth_angle_deg=42.0):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv_layer = bm.loops.layers.uv.verify()
    # Ensure every face has non-zero UVs (fallback box-projection for faces lacking explicit UVs)
    for f in bm.faces:
        has_uv = False
        for loop in f.loops:
            uv = loop[uv_layer].uv
            if abs(uv.x) > 1e-6 or abs(uv.y) > 1e-6:
                has_uv = True
                break
        if not has_uv:
            n = f.normal
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for loop in f.loops:
                co = loop.vert.co
                if az >= ax and az >= ay:
                    loop[uv_layer].uv = (co.x, co.y)
                elif ax >= ay:
                    loop[uv_layer].uv = (co.y, co.z)
                else:
                    loop[uv_layer].uv = (co.x, co.z)

    # Mark sharp edges cleanly for Blender 4.5 weighted normals
    if smooth_angle_deg is not None:
        thresh = math.radians(smooth_angle_deg)
        for f in bm.faces:
            f.smooth = True
        for e in bm.edges:
            if len(e.link_faces) == 2:
                ang = e.calc_face_angle(0.0)
                e.smooth = ang <= thresh
            else:
                e.smooth = False
    else:
        for f in bm.faces:
            f.smooth = True
        for e in bm.edges:
            e.smooth = True

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if mat_name is not None:
        obj.data.materials.append(get_or_create_material(mat_name))
    return obj


def add_weighted_normal(obj):
    mod = obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    mod.keep_sharp = True
    return mod


def add_bevel(obj, width=0.008, segments=2, angle_deg=30.0):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(angle_deg)
    mod.use_clamp_overlap = True
    return mod


def add_subsurf(obj, levels=1):
    mod = obj.modifiers.new("Subsurf", "SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    return mod


def compute_bishop_frames(points, initial_up=Vector((0, 0, 1))):
    """Parallel-transport (Bishop) frames along a 3D polyline — zero twist flips."""
    n = len(points)
    tangents = []
    for i in range(n):
        if i == 0:
            t = (points[1] - points[0]).normalized()
        elif i == n - 1:
            t = (points[-1] - points[-2]).normalized()
        else:
            t = (points[i + 1] - points[i - 1]).normalized()
        if t.length < 1e-6:
            t = Vector((0, 0, 1))
        tangents.append(t)

    # First normal perpendicular to t[0] aligned with initial_up
    t0 = tangents[0]
    u0 = initial_up - t0 * initial_up.dot(t0)
    if u0.length < 1e-4:
        alt = Vector((1, 0, 0)) if abs(t0.x) < 0.9 else Vector((0, 1, 0))
        u0 = alt - t0 * alt.dot(t0)
    u0.normalize()
    b0 = t0.cross(u0).normalized()

    frames = [(t0, b0, u0)]  # (tangent, right/binormal, up/normal)
    for i in range(1, n):
        t_prev, b_prev, u_prev = frames[-1]
        t_cur = tangents[i]
        rot = t_prev.rotation_difference(t_cur)
        u_cur = (rot @ u_prev)
        u_cur = (u_cur - t_cur * u_cur.dot(t_cur)).normalized()
        b_cur = t_cur.cross(u_cur).normalized()
        frames.append((t_cur, b_cur, u_cur))
    return frames


def loft_rings(bm, rings, closed_u=True, cap_start=True, cap_end=True, uv_v_coords=None, uv_u_scale=1.0, uv_v_scale=1.0):
    """Loft a list of 3D vertex rings into clean quad strips + optional caps with UVs."""
    uv_layer = bm.loops.layers.uv.verify()
    n_rings = len(rings)
    n_seg = len(rings[0])
    bm_rings = [[bm.verts.new(p) for p in ring] for ring in rings]

    if uv_v_coords is None:
        uv_v_coords = [0.0]
        for i in range(1, n_rings):
            c0 = sum(rings[i - 1], Vector()) / n_seg
            c1 = sum(rings[i], Vector()) / n_seg
            uv_v_coords.append(uv_v_coords[-1] + (c1 - c0).length)

    u_count = n_seg if closed_u else (n_seg - 1)
    for i in range(n_rings - 1):
        r0 = bm_rings[i]
        r1 = bm_rings[i + 1]
        v0 = uv_v_coords[i] * uv_v_scale
        v1 = uv_v_coords[i + 1] * uv_v_scale
        for j in range(u_count):
            jn = (j + 1) % n_seg
            u0 = (j / float(n_seg)) * uv_u_scale
            u1 = ((j + 1) / float(n_seg)) * uv_u_scale
            try:
                f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
                f.loops[0][uv_layer].uv = (u0, v0)
                f.loops[1][uv_layer].uv = (u1, v0)
                f.loops[2][uv_layer].uv = (u1, v1)
                f.loops[3][uv_layer].uv = (u0, v1)
            except ValueError:
                pass

    if cap_start and closed_u and n_seg >= 3:
        center = sum(rings[0], Vector()) / n_seg
        vc = bm.verts.new(center)
        r0 = bm_rings[0]
        for j in range(n_seg):
            jn = (j + 1) % n_seg
            try:
                f = bm.faces.new((vc, r0[jn], r0[j]))
                a0 = 2 * math.pi * j / n_seg
                a1 = 2 * math.pi * (j + 1) / n_seg
                f.loops[0][uv_layer].uv = (0.5, 0.5)
                f.loops[1][uv_layer].uv = (0.5 + 0.45 * math.cos(a1), 0.5 + 0.45 * math.sin(a1))
                f.loops[2][uv_layer].uv = (0.5 + 0.45 * math.cos(a0), 0.5 + 0.45 * math.sin(a0))
            except ValueError:
                pass

    if cap_end and closed_u and n_seg >= 3:
        center = sum(rings[-1], Vector()) / n_seg
        vc = bm.verts.new(center)
        rl = bm_rings[-1]
        for j in range(n_seg):
            jn = (j + 1) % n_seg
            try:
                f = bm.faces.new((vc, rl[j], rl[jn]))
                a0 = 2 * math.pi * j / n_seg
                a1 = 2 * math.pi * (j + 1) / n_seg
                f.loops[0][uv_layer].uv = (0.5, 0.5)
                f.loops[1][uv_layer].uv = (0.5 + 0.45 * math.cos(a0), 0.5 + 0.45 * math.sin(a0))
                f.loops[2][uv_layer].uv = (0.5 + 0.45 * math.cos(a1), 0.5 + 0.45 * math.sin(a1))
            except ValueError:
                pass


def add_lathe_to_bm(bm, profile_rz, n_seg=24, center=Vector((0, 0, 0)), phase=0.0, cap_bot=True, cap_top=True, uv_u_scale=1.0, uv_v_scale=1.0, radius_mod_fn=None):
    """Revolve a list of (radius, z) points around Z axis."""
    rings = []
    v_coords = []
    acc_v = 0.0
    prev = None
    for idx, (rad, z) in enumerate(profile_rz):
        if prev is not None:
            acc_v += math.hypot(rad - prev[0], z - prev[1])
        v_coords.append(acc_v)
        prev = (rad, z)
        ring = []
        for s in range(n_seg):
            ang = phase + 2.0 * math.pi * s / n_seg
            r_eff = rad
            if radius_mod_fn is not None:
                r_eff = radius_mod_fn(rad, z, ang, idx)
            ring.append(center + Vector((r_eff * math.cos(ang), r_eff * math.sin(ang), z)))
        rings.append(ring)
    loft_rings(
        bm,
        rings,
        closed_u=True,
        cap_start=cap_bot and profile_rz[0][0] > 1e-5,
        cap_end=cap_top and profile_rz[-1][0] > 1e-5,
        uv_v_coords=v_coords,
        uv_u_scale=uv_u_scale,
        uv_v_scale=uv_v_scale,
    )


def add_beveled_box_bm(bm, center, size, rot_euler=(0, 0, 0), bevel_w=0.008, bevel_segs=2):
    """Create a cleanly beveled box inside an existing bmesh."""
    sx, sy, sz = size
    m_scale = Matrix.Diagonal((sx, sy, sz, 1.0))
    m_rot = Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    m_trans = Matrix.Translation(center)
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=m_trans @ m_rot @ m_scale)
    verts = res["verts"]
    edges = list({e for v in verts for e in v.link_edges})
    if bevel_w > 0.0 and bevel_segs > 0:
        bmesh.ops.bevel(
            bm,
            geom=edges,
            offset=bevel_w,
            offset_type="OFFSET",
            segments=bevel_segs,
            profile=0.5,
            affect="EDGES",
            clamp_overlap=True,
        )
    return verts


def displace_bm_stone(bm, scale=4.5, strength=0.012, octaves=3, seed_offset=Vector((1.3, 2.7, 5.1)), z_lock_min=0.02, mask_fn=None):
    """Organic multi-octave granite/stone weathering displacement in bmesh."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.verts.ensure_lookup_table()
    # Compute vertex normals first
    offsets = []
    for v in bm.verts:
        p = v.co
        w = 1.0
        if z_lock_min is not None and p.z < z_lock_min:
            w *= max(0.0, p.z / max(1e-5, z_lock_min))
        if mask_fn is not None:
            w *= mask_fn(p)
        if w <= 1e-5:
            offsets.append(Vector((0, 0, 0)))
            continue
        val = 0.0
        amp = 1.0
        freq = scale
        norm_sum = 0.0
        for _ in range(octaves):
            val += amp * noise.noise((p + seed_offset) * freq)
            norm_sum += amp
            amp *= 0.48
            freq *= 2.12
        val /= max(1e-5, norm_sum)
        offsets.append(v.normal * (val * strength * w))
    for v, off in zip(bm.verts, offsets):
        v.co += off


def add_moss_patch_bm(bm, center, radius_xy, height, normal=Vector((0, 0, 1)), seed=0, subdivisions=2):
    """Sculpt an organic velvety cushion moss tuft conformed along a surface normal."""
    rng = random.Random(seed)
    res = bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0)
    verts = res["verts"]
    rot_q = Vector((0, 0, 1)).rotation_difference(normal.normalized())
    rot_z = Quaternion(Vector((0, 0, 1)), rng.uniform(0, 2 * math.pi))
    seed_v = Vector((rng.uniform(-20, 20), rng.uniform(-20, 20), rng.uniform(-20, 20)))
    rx, ry = radius_xy
    for v in verts:
        p = v.co.copy()
        # Flatten bottom to sit snug on stone/tile, dome top organically
        if p.z < 0.0:
            p.z *= 0.25
        n1 = noise.noise(p * 2.4 + seed_v)
        n2 = noise.noise(p * 5.2 - seed_v)
        radial_mod = 1.0 + 0.34 * n1 + 0.14 * n2
        p.x *= rx * radial_mod
        p.y *= ry * radial_mod
        p.z *= height * (1.0 + 0.35 * n2)
        p = rot_q @ (rot_z @ p)
        v.co = center + p


# ---------------------------------------------------------------------------
# Export & GLB Binary Verification
# ---------------------------------------------------------------------------
def inspect_glb(filepath):
    """Read glTF 2.0 binary JSON chunk to verify exact Y-up bbox, tri count, and materials."""
    with open(filepath, "rb") as f:
        magic, version, length = struct.unpack("<4sII", f.read(12))
        assert magic == b"glTF" and version == 2, f"Invalid GLB: {filepath}"
        chunk_len, chunk_type = struct.unpack("<II", f.read(8))
        j = json.loads(f.read(chunk_len).decode("utf-8"))

    accessors = j.get("accessors", [])
    total_tris = 0
    gmin = [1e9, 1e9, 1e9]
    gmax = [-1e9, -1e9, -1e9]

    # Walk nodes to apply transforms if any
    nodes = j.get("nodes", [])
    meshes = j.get("meshes", [])

    def node_mat(idx):
        nd = nodes[idx]
        if "matrix" in nd:
            m = nd["matrix"]
            return Matrix((m[0:4], m[4:8], m[8:12], m[12:16])).transposed()
        t = Vector(nd.get("translation", [0, 0, 0]))
        r = nd.get("rotation", [0, 0, 0, 1])  # xyzw
        q = Quaternion((r[3], r[0], r[1], r[2]))
        s = Vector(nd.get("scale", [1, 1, 1]))
        return Matrix.Translation(t) @ q.to_matrix().to_4x4() @ Matrix.Diagonal((s.x, s.y, s.z, 1.0))

    # Build parent map
    parents = {}
    for pi, nd in enumerate(nodes):
        for ci in nd.get("children", []):
            parents[ci] = pi

    def world_mat(idx):
        m = node_mat(idx)
        while idx in parents:
            idx = parents[idx]
            m = node_mat(idx) @ m
        return m

    for ni, nd in enumerate(nodes):
        if "mesh" not in nd:
            continue
        wm = world_mat(ni)
        mesh = meshes[nd["mesh"]]
        for prim in mesh.get("primitives", []):
            if "indices" in prim:
                total_tris += accessors[prim["indices"]]["count"] // 3
            else:
                total_tris += accessors[prim["attributes"]["POSITION"]]["count"] // 3
            pos_acc = accessors[prim["attributes"]["POSITION"]]
            if "min" in pos_acc and "max" in pos_acc:
                mn, mx = pos_acc["min"], pos_acc["max"]
                for x in (mn[0], mx[0]):
                    for y in (mn[1], mx[1]):
                        for z in (mn[2], mx[2]):
                            v = wm @ Vector((x, y, z))
                            for k in range(3):
                                gmin[k] = min(gmin[k], v[k])
                                gmax[k] = max(gmax[k], v[k])

    mat_names = [m["name"] for m in j.get("materials", [])]
    has_uv = all(
        "TEXCOORD_0" in prim.get("attributes", {})
        for mesh in meshes
        for prim in mesh.get("primitives", [])
    )
    has_nrm = all(
        "NORMAL" in prim.get("attributes", {})
        for mesh in meshes
        for prim in mesh.get("primitives", [])
    )
    return {
        "file": os.path.basename(filepath),
        "bytes": os.path.getsize(filepath),
        "tris": total_tris,
        "materials": mat_names,
        "min_yup": [round(x, 3) for x in gmin],
        "max_yup": [round(x, 3) for x in gmax],
        "size_yup": [round(gmax[k] - gmin[k], 3) for k in range(3)],
        "has_uv": has_uv,
        "has_normals": has_nrm,
    }


def finalize_and_export(objects, out_path, snap_base_z=True):
    """Apply all modifiers, snap exact base Z=0 (glTF Y=0), export clean binary .glb."""
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")

    # Apply modifiers on every object first so evaluated bounds are exact
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj in objects:
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        for mod in list(obj.modifiers):
            try:
                bpy.ops.object.modifier_apply(modifier=mod.name)
            except Exception:
                pass
        obj.select_set(False)

    # Compute exact combined bounding box in world space
    min_z = 1e9
    for obj in objects:
        mw = obj.matrix_world
        for v in obj.data.vertices:
            wz = (mw @ v.co).z
            if wz < min_z:
                min_z = wz

    if snap_base_z and abs(min_z) > 1e-6:
        for obj in objects:
            obj.location.z -= min_z

    # Apply transforms so glTF node transforms are clean identity
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Export standard binary glTF 2.0 (Y-up, no Draco)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_draco_mesh_compression_enable=False,
        export_normals=True,
        export_texcoords=True,
        export_materials="EXPORT",
        use_selection=True,
    )
    return inspect_glb(out_path)


# ===========================================================================
# 1. SHINTO TORII GATE (Myojin-style, ~8K–12K tris)
# ===========================================================================
def build_shinto_torii():
    """Authentic Myojin-style Shinto Torii Gate (~4.65m tall x 4.48m wide)."""
    objs = []
    pillar_x_base = 1.40
    cant_rad = math.radians(3.3)  # Authentic inward korobi cant
    pillar_h = 3.92

    def pillar_center(side, z):
        return Vector((side * (pillar_x_base - z * math.sin(cant_rad)), 0.0, z))

    def pillar_radius(z):
        t = max(0.0, min(1.0, (z - 0.42) / (pillar_h - 0.42)))
        # Subtle classical entasis bulge
        return 0.200 * (1.0 - 0.19 * t + 0.035 * math.sin(t * math.pi))

    # --- A. Hexagonal Beveled Stone Plinths (Kamebara) ---
    bm_stone = bmesh.new()
    for side in (-1, 1):
        cx = side * pillar_x_base
        # Crisp hand-chiseled 6-faceted hexagonal footing slab fading cleanly into domed kamebara collar
        def hex_mod(rad, z, ang, idx):
            blend = max(0.0, min(1.0, 1.0 - (z - 0.18) / 0.24))
            sec = ((ang + math.pi / 6.0) % (math.pi / 3.0)) - math.pi / 6.0
            hex_r = math.cos(math.pi / 6.0) / max(0.5, math.cos(sec))
            return rad * (1.0 + (hex_r * 1.12 - 1.0) * blend)

        kamebara_prof = [
            (0.39, 0.00),
            (0.39, 0.03),
            (0.375, 0.13),
            (0.355, 0.155),
            (0.345, 0.22),
            (0.325, 0.28),
            (0.295, 0.35),
            (0.262, 0.41),
            (0.236, 0.445),
            (0.222, 0.465),
        ]
        add_lathe_to_bm(
            bm_stone,
            kamebara_prof,
            n_seg=24,
            center=Vector((cx, 0.0, 0.0)),
            phase=math.pi / 6.0,
            cap_bot=True,
            cap_top=True,
            radius_mod_fn=hex_mod,
        )
    displace_bm_stone(bm_stone, scale=7.5, strength=0.006, octaves=3, z_lock_min=0.02)
    obj_stone = bmesh_to_obj("Torii_Kamebara_Stone", bm_stone, "torii_stone_base", smooth_angle_deg=32.0)
    add_weighted_normal(obj_stone)
    objs.append(obj_stone)

    # --- B. Dark Bronze Base Collars (Nemaki) + Rivets + Decorative Hardware ---
    bm_bronze = bmesh.new()
    for side in (-1, 1):
        # Canted bronze sleeve wrapping lower pillar (z = 0.43 .. 1.00)
        z_steps = [0.42, 0.45, 0.48, 0.52, 0.72, 0.94, 0.97, 1.00, 1.015]
        r_offsets = [0.022, 0.026, 0.018, 0.013, 0.012, 0.013, 0.021, 0.020, 0.006]
        rings = []
        n_seg = 24
        for z, roff in zip(z_steps, r_offsets):
            c = pillar_center(side, z)
            r = pillar_radius(z) + roff
            # Tilt ring perpendicular to canted pillar axis
            tilt = Matrix.Rotation(side * cant_rad, 3, "Y")
            ring = []
            for s in range(n_seg):
                a = 2 * math.pi * s / n_seg
                local = Vector((r * math.cos(a), r * math.sin(a), 0.0))
                ring.append(c + tilt @ local)
            rings.append(ring)
        loft_rings(bm_bronze, rings, closed_u=True, cap_start=True, cap_end=True)

        # Dome rivets along top & bottom bronze collar bands
        tilt = Matrix.Rotation(side * cant_rad, 3, "Y")
        for rz in (0.50, 0.96):
            c = pillar_center(side, rz)
            r = pillar_radius(rz) + 0.019
            for k in range(10):
                a = 2 * math.pi * k / 10.0
                pos = c + tilt @ Vector((r * math.cos(a), r * math.sin(a), 0.0))
                bmesh.ops.create_icosphere(
                    bm_bronze,
                    subdivisions=1,
                    radius=0.010,
                    matrix=Matrix.Translation(pos),
                )

    # --- C. Vermilion Columns (Hashira), Nuki Beam, Shimaki Under-beam, Gakuzuka ---
    bm_verm = bmesh.new()
    for side in (-1, 1):
        n_z = 16
        n_seg = 24
        rings = []
        tilt = Matrix.Rotation(side * cant_rad, 3, "Y")
        for iz in range(n_z):
            t = iz / float(n_z - 1)
            z = 0.44 + t * (pillar_h - 0.44)
            c = pillar_center(side, z)
            r = pillar_radius(z)
            ring = []
            for s in range(n_seg):
                a = 2 * math.pi * s / n_seg
                # Subtle organic cedar micro-fluting
                r_f = r * (1.0 + 0.004 * math.sin(a * 6.0 + z * 1.3))
                ring.append(c + tilt @ Vector((r_f * math.cos(a), r_f * math.sin(a), 0.0)))
            rings.append(ring)
        loft_rings(bm_verm, rings, closed_u=True, cap_start=True, cap_end=True, uv_v_scale=0.6)

    # Lower tie beam (Nuki): sweeping gently upward at tips with chamfered cross-section
    nuki_half_w = 1.96
    nuki_z_base = 3.05
    nuki_rings = []
    n_nx = 25
    # Chamfered octagonal rectangular profile (half-y = 0.072, half-z = 0.130, chamfer = 0.014)
    ny, nz, nc = 0.072, 0.130, 0.014
    nuki_prof = [
        (-ny + nc, -nz), (ny - nc, -nz), (ny, -nz + nc), (ny, nz - nc),
        (ny - nc, nz), (-ny + nc, nz), (-ny, nz - nc), (-ny, -nz + nc),
    ]
    for ix in range(n_nx):
        u = -1.0 + 2.0 * ix / float(n_nx - 1)
        x = u * nuki_half_w
        # Gentle upward Myojin smile on Nuki
        z_curve = nuki_z_base + 0.032 * (u ** 2) + 0.025 * (u ** 4)
        dz_dx = (0.064 * u + 0.100 * (u ** 3)) / nuki_half_w
        # Slight outward slant at extreme ends
        end_slant = 0.12 * (u ** 5)
        ring = []
        for py, pz in nuki_prof:
            # Apply slight end bevel cant
            x_off = pz * end_slant
            z_off = pz - x_off * dz_dx
            ring.append(Vector((x + x_off, py, z_curve + z_off)))
        nuki_rings.append(ring)
    loft_rings(bm_verm, nuki_rings, closed_u=True, cap_start=True, cap_end=True, uv_v_scale=0.5)

    # Bronze decorative end-caps on the Nuki tips
    for side in (-1, 1):
        cap_rings = []
        for du in (0.945, 0.992, 1.006):
            u = side * du
            x = u * nuki_half_w
            z_c = nuki_z_base + 0.032 * (u ** 2) + 0.025 * (u ** 4)
            end_slant = 0.12 * (u ** 5)
            sc = 1.08 if du < 1.0 else 0.96
            ring = [Vector((x + pz * end_slant, py * sc, z_c + pz * sc)) for (py, pz) in nuki_prof]
            cap_rings.append(ring)
        if side < 0:
            cap_rings.reverse()
        loft_rings(bm_bronze, cap_rings, closed_u=True, cap_start=True, cap_end=True)

    # Sweeping Myojin Sori Curve Helper for Shimaki & Kasagi
    def sori_z(u):
        # Authentic sweeping Japanese parabolic+quartic upward roof curve
        return 0.055 * (u ** 2) + 0.315 * (u ** 4)

    # Shimaki (vermilion curved under-beam directly below Kasagi)
    shim_half_w = 1.98
    shim_z0 = 3.84
    shim_rings = []
    n_sx = 33
    # Trapezoidal beveled cross-section (wider on top, narrower underneath)
    shim_prof = [
        (-0.132, -0.075), (0.132, -0.075),
        (0.145, -0.055), (0.172, 0.068),
        (0.160, 0.082), (-0.160, 0.082),
        (-0.172, 0.068), (-0.145, -0.055),
    ]
    for ix in range(n_sx):
        u = -1.0 + 2.0 * ix / float(n_sx - 1)
        x = u * shim_half_w
        zc = shim_z0 + sori_z(u)
        # Dramatic splayed oblique Myojin end-cut flaring outward at tips
        tip_splay = 0.42 * (u ** 3)
        w_flare = 1.0 + 0.10 * (u ** 2)
        ring = []
        for py, pz in shim_prof:
            ring.append(Vector((x + pz * tip_splay, py * w_flare, zc + pz)))
        shim_rings.append(ring)
    loft_rings(bm_verm, shim_rings, closed_u=True, cap_start=True, cap_end=True, uv_v_scale=0.5)

    # Central vertical strut (Gakuzuka) connecting Nuki (z=3.17) to Shimaki (z=3.79)
    add_beveled_box_bm(bm_verm, Vector((0, 0, 3.475)), (0.20, 0.14, 0.65), bevel_w=0.012, bevel_segs=2)
    # Carved stepped bracket blocks (Masu / Hijiki shoulder scrolls) on Gakuzuka top & bottom
    add_beveled_box_bm(bm_verm, Vector((0, 0, 3.76)), (0.36, 0.20, 0.075), bevel_w=0.010, bevel_segs=2)
    add_beveled_box_bm(bm_verm, Vector((0, 0, 3.21)), (0.30, 0.18, 0.065), bevel_w=0.010, bevel_segs=2)

    obj_verm = bmesh_to_obj("Torii_Vermilion", bm_verm, "torii_vermilion", smooth_angle_deg=38.0)
    add_weighted_normal(obj_verm)
    objs.append(obj_verm)

    # --- D. Dark Cap (Kasagi Sweeping Roof Lintel, Daiwa Collars, Kusabi Wedges, Hengaku Tablet) ---
    bm_dark = bmesh.new()

    # Kasagi: iconic pentagonal sweeping Myojin roof cap with raised center ridge!
    kasa_half_w = 2.15
    kasa_z0 = 3.98
    kasa_rings = []
    n_kx = 37
    # Authentic Myojin pentagonal roof profile with overhanging drip eaves & central ridge cap
    kasa_prof = [
        (-0.215, -0.055),  # left under-eave inner
        (0.215, -0.055),   # right under-eave inner
        (0.285, -0.015),   # right eave soffit
        (0.305, 0.022),    # right eave drip tip
        (0.282, 0.052),    # right eave upper fascia
        (0.088, 0.145),    # right roof slope to ridge shoulder
        (0.072, 0.195),    # right ridge wall
        (0.040, 0.215),    # ridge crest right
        (-0.040, 0.215),   # ridge crest left
        (-0.072, 0.195),   # left ridge wall
        (-0.088, 0.145),   # left roof slope to ridge shoulder
        (-0.282, 0.052),   # left eave upper fascia
        (-0.305, 0.022),   # left eave drip tip
        (-0.285, -0.015),  # left eave soffit
    ]
    for ix in range(n_kx):
        u = -1.0 + 2.0 * ix / float(n_kx - 1)
        x = u * kasa_half_w
        # Kasagi sweeps slightly higher at tips than Shimaki for dramatic horn lift!
        zc = kasa_z0 + sori_z(u) * 1.14
        tip_splay = 0.56 * (u ** 3)
        w_flare = 1.0 + 0.14 * (u ** 2)
        h_flare = 1.0 + 0.16 * (u ** 4)
        ring = []
        for py, pz in kasa_prof:
            ring.append(Vector((x + pz * tip_splay, py * w_flare, zc + pz * h_flare)))
        kasa_rings.append(ring)
    loft_rings(bm_dark, kasa_rings, closed_u=True, cap_start=True, cap_end=True, uv_v_scale=0.45)

    # Bronze decorative ridge end caps & collar bands at both Kasagi tips
    for side in (-1, 1):
        tip_rings = []
        for du in (0.93, 0.985, 1.005):
            u = side * du
            x = u * kasa_half_w
            zc = kasa_z0 + sori_z(u) * 1.14
            tip_splay = 0.56 * (u ** 3)
            w_flare = (1.0 + 0.14 * (u ** 2)) * (1.04 if du < 1.0 else 0.98)
            h_flare = (1.0 + 0.16 * (u ** 4)) * (1.04 if du < 1.0 else 0.98)
            ring = [Vector((x + pz * tip_splay, py * w_flare, zc + pz * h_flare)) for (py, pz) in kasa_prof]
            tip_rings.append(ring)
        if side < 0:
            tip_rings.reverse()
        loft_rings(bm_bronze, tip_rings, closed_u=True, cap_start=True, cap_end=True)

    # Daiwa: turned dark collar rings at pillar tops right beneath Shimaki
    for side in (-1, 1):
        c_top = pillar_center(side, 3.74)
        r_top = pillar_radius(3.74)
        daiwa_prof = [
            (r_top + 0.002, 0.00),
            (r_top + 0.036, 0.025),
            (r_top + 0.044, 0.065),
            (r_top + 0.032, 0.105),
            (r_top + 0.046, 0.135),
            (r_top + 0.046, 0.165),
            (r_top + 0.010, 0.185),
        ]
        tilt = Matrix.Rotation(side * cant_rad, 3, "Y")
        rings = []
        for rad, dz in daiwa_prof:
            ring = [
                c_top + tilt @ Vector((rad * math.cos(2 * math.pi * s / 24), rad * math.sin(2 * math.pi * s / 24), dz))
                for s in range(24)
            ]
            rings.append(ring)
        loft_rings(bm_dark, rings, closed_u=True, cap_start=True, cap_end=True)

    # Kusabi: authentic wedged dark keys driven into both sides of both pillars around Nuki
    for side in (-1, 1):
        px = pillar_center(side, nuki_z_base).x
        pr = pillar_radius(nuki_z_base)
        for in_out in (-1, 1):
            wx = px + in_out * (pr + 0.055)
            for tb in (-1, 1):
                wz = nuki_z_base + tb * 0.145
                # Trapezoidal wedge tilted slightly to bite against the pillar
                add_beveled_box_bm(
                    bm_dark,
                    Vector((wx, 0.0, wz)),
                    (0.11, 0.185, 0.052),
                    rot_euler=(0.0, -in_out * tb * 0.12, 0.0),
                    bevel_w=0.006,
                    bevel_segs=2,
                )

    # Hengaku: Framed central shrine plaque mounted proudly on front (-Y) and back (+Y) of Gakuzuka
    plaque_w, plaque_h = 0.50, 0.70
    plaque_z = 3.48
    for face_dir in (-1, 1):
        py = face_dir * 0.105
        tilt_x = face_dir * math.radians(4.5)  # Subtle downward worship tilt
        m_plaque = Matrix.Translation(Vector((0.0, py, plaque_z))) @ Euler((tilt_x, 0, 0), "XYZ").to_matrix().to_4x4()

        # Recessed dark lacquered tablet backboard
        res = bmesh.ops.create_cube(bm_dark, size=1.0, matrix=m_plaque @ Matrix.Diagonal((plaque_w, 0.045, plaque_h, 1.0)))
        edges = list({e for v in res["verts"] for e in v.link_edges})
        bmesh.ops.bevel(bm_dark, geom=edges, offset=0.006, segments=2, affect="EDGES", clamp_overlap=True)

        # Mitered raised frame stiles (top, bottom, left, right)
        ft = 0.052
        fd = 0.068
        frame_parts = [
            (Vector((0, face_dir * 0.018, plaque_h * 0.5 - ft * 0.5)), (plaque_w + 0.02, fd, ft)),
            (Vector((0, face_dir * 0.018, -plaque_h * 0.5 + ft * 0.5)), (plaque_w + 0.02, fd, ft)),
            (Vector((-plaque_w * 0.5 + ft * 0.5, face_dir * 0.018, 0)), (ft, fd, plaque_h - ft * 1.6)),
            (Vector((plaque_w * 0.5 - ft * 0.5, face_dir * 0.018, 0)), (ft, fd, plaque_h - ft * 1.6)),
        ]
        for off, sz in frame_parts:
            res = bmesh.ops.create_cube(bm_dark, size=1.0, matrix=m_plaque @ Matrix.Translation(off) @ Matrix.Diagonal((*sz, 1.0)))
            edges = list({e for v in res["verts"] for e in v.link_edges})
            bmesh.ops.bevel(bm_dark, geom=edges, offset=0.007, segments=2, affect="EDGES", clamp_overlap=True)

        # 4 Ornate bronze corner brackets (kanagu) + raised gilt shrine calligraphy strokes
        for sx in (-1, 1):
            for sz_s in (-1, 1):
                cx = sx * (plaque_w * 0.5 - 0.02)
                cz = sz_s * (plaque_h * 0.5 - 0.02)
                for off_b, sz_b in [
                    (Vector((cx - sx * 0.03, face_dir * 0.026, cz)), (0.11, 0.062, 0.048)),
                    (Vector((cx, face_dir * 0.026, cz - sz_s * 0.03)), (0.048, 0.062, 0.11)),
                ]:
                    res = bmesh.ops.create_cube(bm_bronze, size=1.0, matrix=m_plaque @ Matrix.Translation(off_b) @ Matrix.Diagonal((*sz_b, 1.0)))
                    edges = list({e for v in res["verts"] for e in v.link_edges})
                    bmesh.ops.bevel(bm_bronze, geom=edges, offset=0.004, segments=1, affect="EDGES", clamp_overlap=True)

        # Stylized embossed shrine crest / vertical calligraphy strokes on front face
        if face_dir == -1:
            strokes = [
                # Top kanji-like emblem ("木")
                (Vector((0.0, -0.028, 0.18)), (0.17, 0.014, 0.022), 0.0),
                (Vector((0.0, -0.028, 0.145)), (0.024, 0.014, 0.15), 0.0),
                (Vector((-0.055, -0.028, 0.125)), (0.020, 0.014, 0.11), 0.55),
                (Vector((0.055, -0.028, 0.125)), (0.020, 0.014, 0.11), -0.55),
                # Middle emblem ("漏" / "日")
                (Vector((0.0, -0.028, -0.03)), (0.13, 0.014, 0.020), 0.0),
                (Vector((0.0, -0.028, -0.09)), (0.13, 0.014, 0.020), 0.0),
                (Vector((0.0, -0.028, -0.15)), (0.14, 0.014, 0.020), 0.0),
                (Vector((-0.06, -0.028, -0.09)), (0.022, 0.014, 0.14), 0.0),
                (Vector((0.06, -0.028, -0.09)), (0.022, 0.014, 0.14), 0.0),
            ]
            for pos_s, sz_s, rz_s in strokes:
                m_s = m_plaque @ Matrix.Translation(pos_s) @ Euler((0, rz_s, 0), "XYZ").to_matrix().to_4x4() @ Matrix.Diagonal((*sz_s, 1.0))
                bmesh.ops.create_cube(bm_bronze, size=1.0, matrix=m_s)

    obj_dark = bmesh_to_obj("Torii_Kasagi_DarkCap", bm_dark, "torii_dark_cap", smooth_angle_deg=35.0)
    add_weighted_normal(obj_dark)
    objs.append(obj_dark)

    obj_bronze = bmesh_to_obj("Torii_Bronze_Hardware", bm_bronze, "torii_bronze", smooth_angle_deg=38.0)
    add_weighted_normal(obj_bronze)
    objs.append(obj_bronze)

    return objs


# ===========================================================================
# 2. JAPANESE MAPLE TREE (Acer palmatum, ~12K–18K tris)
# ===========================================================================
def build_japanese_maple_tree():
    """Hero gnarled Japanese Maple (~5.8m tall, overhanging sinuous boughs,
    460+ cupped/arched UV-mapped layered foliage clusters)."""
    rng = random.Random(4021)
    bm_bark = bmesh.new()
    bm_foliage = bmesh.new()

    def eval_catmull(pts, t):
        n = len(pts) - 1
        u = max(0.0, min(1.0, t)) * n
        i = min(int(u), n - 1)
        f = u - i
        p0 = pts[max(0, i - 1)]
        p1 = pts[i]
        p2 = pts[min(n, i + 1)]
        p3 = pts[min(n, i + 2)]
        f2 = f * f
        f3 = f2 * f
        return 0.5 * (
            (2.0 * p1)
            + (-p0 + p2) * f
            + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * f2
            + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * f3
        )

    def add_organic_branch(ctrl_pts, r_start, r_end, n_steps=12, n_seg=8, flute_amp=0.0, twist=0.0, cap_start=False, cap_end=True):
        sampled = [eval_catmull(ctrl_pts, i / float(n_steps - 1)) for i in range(n_steps)]
        frames = compute_bishop_frames(sampled)
        rings = []
        v_coords = [0.0]
        for i in range(1, n_steps):
            v_coords.append(v_coords[-1] + (sampled[i] - sampled[i - 1]).length)

        for i in range(n_steps):
            t = i / float(n_steps - 1)
            # Smooth botanical tapering + subtle base flare
            rad = r_start * ((1.0 - t) ** 0.85) + r_end * (t ** 0.85)
            _, b_vec, u_vec = frames[i]
            ring = []
            for s in range(n_seg):
                a = 2.0 * math.pi * s / n_seg
                # Organic twisted bark fluting near base
                flute = 1.0 + flute_amp * (1.0 - 0.7 * t) * math.sin(a * 5.0 + twist * t)
                wob = 1.0 + 0.06 * math.sin(a * 3.0 + t * 7.0)
                rr = rad * flute * wob
                ring.append(sampled[i] + b_vec * (rr * math.cos(a)) + u_vec * (rr * math.sin(a)))
            rings.append(ring)

        loft_rings(
            bm_bark,
            rings,
            closed_u=True,
            cap_start=cap_start,
            cap_end=cap_end,
            uv_v_coords=v_coords,
            uv_u_scale=1.0,
            uv_v_scale=0.8,
        )
        return sampled, frames

    # --- A. Main Gnarled Leaning Trunk (graceful Kyoto niwaki S-curve overhanging -Y / +X) ---
    trunk_pts = [
        Vector((0.0, 0.0, 0.00)),
        Vector((0.10, -0.07, 0.52)),
        Vector((0.32, -0.24, 1.15)),
        Vector((0.46, -0.40, 1.78)),
        Vector((0.40, -0.46, 2.34)),
    ]
    add_organic_branch(trunk_pts, r_start=0.31, r_end=0.145, n_steps=18, n_seg=16, flute_amp=0.16, twist=2.4, cap_start=True, cap_end=False)

    # --- B. Sculpted Organic Root Flare (Nebari) blending smoothly from fluted trunk into Z=0 ---
    root_angles = [0.10, 1.02, 2.02, 3.12, 4.18, 5.25]
    for idx, ra in enumerate(root_angles):
        ca, sa = math.cos(ra), math.sin(ra)
        r_len = rng.uniform(0.78, 1.12)
        bend = rng.uniform(-0.18, 0.18)
        perp = Vector((-sa, ca, 0.0))
        d = Vector((ca, sa, 0.0))
        r_pts = [
            Vector((0.04 * ca, 0.04 * sa, 0.62)),
            d * (0.24 * r_len) + perp * (0.04 * bend) + Vector((0, 0, 0.28)),
            d * (0.56 * r_len) + perp * (0.10 * bend) + Vector((0, 0, 0.095)),
            d * (0.84 * r_len) + perp * (0.09 * bend) + Vector((0, 0, 0.032)),
            d * r_len + perp * (0.05 * bend) + Vector((0, 0, 0.008)),
        ]
        add_organic_branch(r_pts, r_start=0.155, r_end=0.020, n_steps=10, n_seg=9, flute_amp=0.10, cap_start=False, cap_end=True)

    # --- C. 5 Sweeping Primary Boughs (multi-tier asymmetric Japanese maple crown!) ---
    primary_specs = [
        # 1. Iconic low-sweeping overhanging pond bough (stretches dramatically toward -Y, +X)
        {
            "pts": [
                Vector((0.40, -0.34, 1.54)),
                Vector((0.96, -0.74, 1.88)),
                Vector((1.68, -1.16, 2.18)),
                Vector((2.34, -1.48, 2.34)),
                Vector((2.76, -1.66, 2.50)),
            ],
            "r0": 0.130, "r1": 0.032, "n_sec": 5,
        },
        # 2. High dramatic crowning leader (rises to ~5.6m, arches gracefully forward)
        {
            "pts": [
                Vector((0.40, -0.44, 2.26)),
                Vector((0.28, -0.40, 3.12)),
                Vector((0.44, -0.60, 3.98)),
                Vector((0.76, -0.92, 4.66)),
                Vector((1.00, -1.14, 5.08)),
            ],
            "r0": 0.138, "r1": 0.030, "n_sec": 5,
        },
        # 3. Mid-left counter-balance sweeping bough (stretches toward -X, -Y)
        {
            "pts": [
                Vector((0.40, -0.38, 1.96)),
                Vector((-0.26, -0.60, 2.46)),
                Vector((-1.04, -0.82, 2.86)),
                Vector((-1.72, -0.92, 3.08)),
                Vector((-2.18, -0.96, 3.24)),
            ],
            "r0": 0.122, "r1": 0.028, "n_sec": 5,
        },
        # 4. Mid-back right canopy tier (balances silhouette in +X, +Y)
        {
            "pts": [
                Vector((0.42, -0.42, 2.16)),
                Vector((0.96, 0.05, 2.74)),
                Vector((1.54, 0.48, 3.20)),
                Vector((2.02, 0.80, 3.44)),
                Vector((2.32, 0.96, 3.58)),
            ],
            "r0": 0.114, "r1": 0.026, "n_sec": 4,
        },
        # 5. Upper-left back crown tier (fills upper silhouette in -X, +Y)
        {
            "pts": [
                Vector((0.32, -0.42, 3.02)),
                Vector((-0.22, 0.04, 3.66)),
                Vector((-0.82, 0.48, 4.18)),
                Vector((-1.36, 0.78, 4.44)),
                Vector((-1.70, 0.92, 4.58)),
            ],
            "r0": 0.098, "r1": 0.024, "n_sec": 4,
        },
    ]

    foliage_anchors = []  # (pos, outward_dir, radius_spread, card_count)

    for p_idx, pspec in enumerate(primary_specs):
        p_sampled, _ = add_organic_branch(
            pspec["pts"], r_start=pspec["r0"], r_end=pspec["r1"],
            n_steps=13, n_seg=11, flute_amp=0.06, cap_start=False, cap_end=True,
        )
        # Crown tip anchor on primary bough
        p_tip_dir = (p_sampled[-1] - p_sampled[-3]).normalized()
        foliage_anchors.append((p_sampled[-1], p_tip_dir, 0.78, 28))

        n_sec = pspec["n_sec"]
        for s_idx in range(n_sec):
            t_attach = 0.24 + 0.66 * (s_idx / float(max(1, n_sec - 1)))
            attach_pt = eval_catmull(pspec["pts"], t_attach)
            parent_dir = (eval_catmull(pspec["pts"], min(1.0, t_attach + 0.08)) - attach_pt).normalized()
            side_sign = 1.0 if (s_idx + p_idx) % 2 == 0 else -1.0
            horiz_perp = Vector((-parent_dir.y, parent_dir.x, 0.0))
            if horiz_perp.length < 1e-4:
                horiz_perp = Vector((1, 0, 0))
            horiz_perp.normalize()

            # Fan secondary branches mostly horizontally with graceful upward Japanese flick at tips
            sec_dir = (parent_dir * 0.62 + horiz_perp * (side_sign * rng.uniform(0.55, 0.88))).normalized()
            sec_dir.z = rng.uniform(0.10, 0.34)
            sec_dir.normalize()
            sec_len = rng.uniform(0.86, 1.32) * (1.10 - 0.24 * t_attach)

            s_pts = [
                attach_pt,
                attach_pt + sec_dir * (sec_len * 0.36) + Vector((0, 0, rng.uniform(0.08, 0.20))),
                attach_pt + sec_dir * (sec_len * 0.72) + Vector((0, 0, rng.uniform(0.04, 0.18))),
                attach_pt + sec_dir * sec_len + Vector((0, 0, rng.uniform(0.08, 0.24))),
            ]
            r_sec0 = pspec["r0"] * (1.0 - 0.55 * t_attach) * 0.58
            s_sampled, _ = add_organic_branch(
                s_pts, r_start=r_sec0, r_end=0.013, n_steps=8, n_seg=7, cap_start=False, cap_end=True
            )
            foliage_anchors.append((s_sampled[-1], sec_dir, 0.68, 18))

            # 3 fine dark tertiary forked twigs per secondary branch for lush Kyoto filigree!
            for tw_i in range(3):
                tw_t = 0.36 + 0.28 * tw_i
                tw_base = eval_catmull(s_pts, tw_t)
                tw_side = 1.0 if tw_i % 2 == 0 else -1.0
                tw_perp = Vector((-sec_dir.y, sec_dir.x, 0.0)).normalized()
                tw_dir = (sec_dir * 0.62 + tw_perp * (tw_side * rng.uniform(0.45, 0.80)) + Vector((0, 0, rng.uniform(0.06, 0.26)))).normalized()
                tw_len = rng.uniform(0.42, 0.68)
                tw_pts = [
                    tw_base,
                    tw_base + tw_dir * (tw_len * 0.52) + Vector((0, 0, 0.05)),
                    tw_base + tw_dir * tw_len + Vector((0, 0, 0.08)),
                ]
                add_organic_branch(tw_pts, r_start=max(0.015, r_sec0 * 0.44), r_end=0.006, n_steps=5, n_seg=5, cap_start=False, cap_end=True)
                foliage_anchors.append((tw_pts[-1], tw_dir, 0.50, 7))

    # --- D. 800+ Cupped, Arched UV-Mapped Layered Foliage Cards (Clean [0,1] UVs per card!) ---
    uv_layer = bm_foliage.loops.layers.uv.verify()

    def add_cupped_maple_card(center, yaw, pitch, roll, width, length, arch, cup):
        """Build a 2x2 subdivided gently arched & cupped leaf-spray card (8 tris)
        with exact [0,1]x[0,1] UVs for maple_leaf_atlas.webp."""
        rot = Euler((pitch, roll, yaw), "XYZ").to_matrix()
        grid = []
        for iv in range(3):
            v = iv / 2.0  # 0 at stem base -> 1 at leaf tip
            row = []
            for iu in range(3):
                u = iu / 2.0  # 0 left -> 1 right
                x_loc = (u - 0.5) * width
                y_loc = (v - 0.18) * length
                # Graceful downward droop arch along length + gentle transverse cupping
                z_arch = arch * (4.0 * v * (1.0 - v)) - 0.35 * arch * (v * v)
                z_cup = cup * (1.0 - ((u - 0.5) * 2.0) ** 2)
                p = center + rot @ Vector((x_loc, y_loc, z_arch + z_cup))
                row.append(bm_foliage.verts.new(p))
            grid.append(row)

        for iv in range(2):
            v0, v1 = iv / 2.0, (iv + 1) / 2.0
            for iu in range(2):
                u0, u1 = iu / 2.0, (iu + 1) / 2.0
                f = bm_foliage.faces.new((grid[iv][iu], grid[iv][iu + 1], grid[iv + 1][iu + 1], grid[iv + 1][iu]))
                f.smooth = True
                f.loops[0][uv_layer].uv = (u0, v0)
                f.loops[1][uv_layer].uv = (u1, v0)
                f.loops[2][uv_layer].uv = (u1, v1)
                f.loops[3][uv_layer].uv = (u0, v1)

    total_cards = 0
    for anchor_pos, out_dir, spread, count in foliage_anchors:
        for c_i in range(count):
            # Layered horizontal cloud distribution (flattened Kyoto momiji canopy domes!)
            ang = rng.uniform(0.0, 2.0 * math.pi)
            rad = spread * (rng.random() ** 0.55)
            dz = rng.uniform(-0.18, 0.30) * (1.0 - 0.42 * (rad / max(0.01, spread)))
            pos = anchor_pos + Vector((rad * math.cos(ang), rad * math.sin(ang), dz))

            # Orient cards radially outward with gentle cascading droop & variety
            card_yaw = math.atan2(pos.y - anchor_pos.y, pos.x - anchor_pos.x) - math.pi * 0.5 + rng.uniform(-0.62, 0.62)
            card_pitch = rng.uniform(-0.38, 0.24) - 0.18 * (rad / max(0.01, spread))
            card_roll = rng.uniform(-0.30, 0.30)
            w = rng.uniform(0.46, 0.72)
            l = rng.uniform(0.50, 0.76)
            arch = rng.uniform(0.06, 0.13)
            cup = rng.uniform(0.03, 0.075)
            add_cupped_maple_card(pos, card_yaw, card_pitch, card_roll, w, l, arch, cup)
            total_cards += 1

    print(f"  [japanese_maple_tree] Generated {total_cards} cupped foliage cards")

    obj_bark = bmesh_to_obj("Maple_Gnarled_Bark", bm_bark, "maple_bark", smooth_angle_deg=None)
    obj_fol = bmesh_to_obj("Maple_Foliage_Cards", bm_foliage, "maple_foliage_cards", smooth_angle_deg=None)
    return [obj_bark, obj_fol]


# ===========================================================================
# 3. STONE LANTERNS: YUKIMI-DORO & KASUGA-DORO (~5K–8K tris each)
# ===========================================================================
def _build_pierced_hex_hibukuro(bm_stone, z_bot, z_top, rad, pillar_r=0.026):
    """Build a hollowed, genuinely pierced hexagonal stone firebox (hibukuro)
    with 6 chamfered corner pillars, open arched viewing windows, and carved
    crescent moon / sun / lattice stone window screens."""
    h = z_top - z_bot
    # Bottom & top hexagonal collar frames (hollow ring with inner opening)
    for z_ring, thk in ((z_bot, 0.032), (z_top - 0.032, 0.032)):
        for s in range(6):
            a0 = s * math.pi / 3.0 + math.pi / 6.0
            a1 = (s + 1) * math.pi / 3.0 + math.pi / 6.0
            p0 = Vector((rad * math.cos(a0), rad * math.sin(a0), z_ring + thk * 0.5))
            p1 = Vector((rad * math.cos(a1), rad * math.sin(a1), z_ring + thk * 0.5))
            mid = (p0 + p1) * 0.5
            seg_len = (p1 - p0).length + 0.015
            ang = math.atan2(p1.y - p0.y, p1.x - p0.x)
            add_beveled_box_bm(bm_stone, mid, (seg_len, 0.052, thk), rot_euler=(0, 0, ang), bevel_w=0.004, bevel_segs=1)

    # 6 Chamfered hexagonal corner mullions
    for s in range(6):
        a = s * math.pi / 3.0 + math.pi / 6.0
        cx, cy = (rad - 0.005) * math.cos(a), (rad - 0.005) * math.sin(a)
        prof = [
            (pillar_r * 1.12, z_bot + 0.025),
            (pillar_r * 0.96, z_bot + 0.065),
            (pillar_r * 0.94, z_top - 0.065),
            (pillar_r * 1.12, z_top - 0.025),
        ]
        add_lathe_to_bm(bm_stone, prof, n_seg=8, center=Vector((cx, cy, 0.0)), phase=a, cap_bot=True, cap_top=True)

    # 6 Faceted window panels:
    # Faces 0, 2, 4 -> Open arched viewing windows (with delicate upper carved arch spandrels)
    # Face 1 -> Pierced Full Sun (circular cutout ring built from 12 stone wedge segments!)
    # Face 3 -> Pierced Crescent Moon cutout + stone frame
    # Face 5 -> Traditional carved vertical & horizontal latticework bars
    z_mid = (z_bot + z_top) * 0.5
    win_h = h - 0.064
    face_w = rad * 0.96  # side length of hexagon

    for s in range(6):
        a0 = s * math.pi / 3.0 + math.pi / 6.0
        a1 = (s + 1) * math.pi / 3.0 + math.pi / 6.0
        face_ang = (a0 + a1) * 0.5
        normal = Vector((math.cos(face_ang), math.sin(face_ang), 0.0))
        tang = Vector((-math.sin(face_ang), math.cos(face_ang), 0.0))
        center = normal * (rad * math.cos(math.pi / 6.0) - 0.004) + Vector((0, 0, z_mid))
        panel_thk = 0.026
        rot_z = face_ang + math.pi * 0.5

        if s in (0, 2, 4):
            # Open window with carved upper arch spandrels & low stone sill lip (s=4 faces straight -Y front!)
            # Actually let's put Crescent Moon on front-left (s=3, ang=-120 deg) and Full Sun on front-right (s=5, ang=0 deg -> Wait:
            # s=0: 60 deg (+X,+Y), s=1: 120 deg (-X,+Y), s=2: 180 deg (-X), s=3: 240 deg (-X,-Y FRONT-LEFT!),
            # s=4: 300 deg (+X,-Y FRONT-RIGHT!), s=5: 360/0 deg (+X)
            # So let's keep s=4 open arch on front-right, s=3 Crescent Moon on front-left, s=5 Full Sun on right-front!
            add_beveled_box_bm(bm_stone, center + Vector((0, 0, -win_h * 0.44)), (face_w * 0.86, panel_thk, win_h * 0.14), rot_euler=(0, 0, rot_z), bevel_w=0.003, bevel_segs=1)
            for side_x in (-1, 1):
                sp_pos = center + tang * (side_x * face_w * 0.30) + Vector((0, 0, win_h * 0.36))
                add_beveled_box_bm(bm_stone, sp_pos, (face_w * 0.28, panel_thk, win_h * 0.24), rot_euler=(0, 0, rot_z), bevel_w=0.004, bevel_segs=1)

        elif s == 5:
            # Pierced FULL SUN (Nichirin) stone screen: true circular aperture surrounded by beveled stone!
            hole_r = min(face_w, win_h) * 0.26
            n_ring = 16
            half_w = face_w * 0.44
            half_h = win_h * 0.48
            # Build clean front/back pierced quad ring from inner circle to outer rectangular border
            inner_f, inner_b, outer_f, outer_b = [], [], [], []
            for k in range(n_ring):
                th = 2.0 * math.pi * k / n_ring
                ct, st = math.cos(th), math.sin(th)
                ix, iz = hole_r * ct, hole_r * st
                # Project ray onto outer rectangle [-half_w, half_w] x [-half_h, half_h]
                tx = half_w / abs(ct) if abs(ct) > 1e-4 else 1e9
                tz = half_h / abs(st) if abs(st) > 1e-4 else 1e9
                tt = min(tx, tz)
                ox, oz = ct * tt, st * tt
                inner_f.append(bm_stone.verts.new(center + tang * ix + Vector((0, 0, iz)) + normal * (panel_thk * 0.5)))
                inner_b.append(bm_stone.verts.new(center + tang * ix + Vector((0, 0, iz)) - normal * (panel_thk * 0.5)))
                outer_f.append(bm_stone.verts.new(center + tang * ox + Vector((0, 0, oz)) + normal * (panel_thk * 0.5)))
                outer_b.append(bm_stone.verts.new(center + tang * ox + Vector((0, 0, oz)) - normal * (panel_thk * 0.5)))
            for k in range(n_ring):
                kn = (k + 1) % n_ring
                bm_stone.faces.new((inner_f[k], outer_f[k], outer_f[kn], inner_f[kn]))
                bm_stone.faces.new((outer_b[k], inner_b[k], inner_b[kn], outer_b[kn]))
                bm_stone.faces.new((inner_f[k], inner_f[kn], inner_b[kn], inner_b[k]))
                bm_stone.faces.new((outer_f[kn], outer_f[k], outer_b[k], outer_b[kn]))

        elif s == 3:
            # Pierced CRESCENT MOON (Mikazuki) stone screen: outer ring + protruding moon-shadow lobe!
            hole_r = min(face_w, win_h) * 0.28
            n_ring = 18
            half_w = face_w * 0.44
            half_h = win_h * 0.48
            inner_f, inner_b, outer_f, outer_b = [], [], [], []
            for k in range(n_ring):
                th = 2.0 * math.pi * k / n_ring
                ct, st = math.cos(th), math.sin(th)
                # Indent the right half smoothly inward to form an unmistakable crescent moon silhouette!
                if ct > 0.0:
                    ix = hole_r * (0.20 * ct - 0.18 * (1.0 - st * st))
                    iz = hole_r * st * 0.92
                else:
                    ix = hole_r * ct
                    iz = hole_r * st
                tx = half_w / abs(ct) if abs(ct) > 1e-4 else 1e9
                tz = half_h / abs(st) if abs(st) > 1e-4 else 1e9
                tt = min(tx, tz)
                ox, oz = ct * tt, st * tt
                inner_f.append(bm_stone.verts.new(center + tang * ix + Vector((0, 0, iz)) + normal * (panel_thk * 0.5)))
                inner_b.append(bm_stone.verts.new(center + tang * ix + Vector((0, 0, iz)) - normal * (panel_thk * 0.5)))
                outer_f.append(bm_stone.verts.new(center + tang * ox + Vector((0, 0, oz)) + normal * (panel_thk * 0.5)))
                outer_b.append(bm_stone.verts.new(center + tang * ox + Vector((0, 0, oz)) - normal * (panel_thk * 0.5)))
            for k in range(n_ring):
                kn = (k + 1) % n_ring
                bm_stone.faces.new((inner_f[k], outer_f[k], outer_f[kn], inner_f[kn]))
                bm_stone.faces.new((outer_b[k], inner_b[k], inner_b[kn], outer_b[kn]))
                bm_stone.faces.new((inner_f[k], inner_f[kn], inner_b[kn], inner_b[k]))
                bm_stone.faces.new((outer_f[kn], outer_f[k], outer_b[k], outer_b[kn]))

        else:
            # Pierced traditional stone latticework mullions (2 vertical + 2 horizontal bars)
            for vx in (-0.16, 0.16):
                add_beveled_box_bm(bm_stone, center + tang * (face_w * vx), (0.020, panel_thk * 0.85, win_h * 0.98), rot_euler=(0, 0, rot_z), bevel_w=0.003, bevel_segs=1)
            for hz in (-0.18, 0.18):
                add_beveled_box_bm(bm_stone, center + Vector((0, 0, win_h * hz)), (face_w * 0.86, panel_thk * 0.85, 0.020), rot_euler=(0, 0, rot_z), bevel_w=0.003, bevel_segs=1)


def _add_hex_pagoda_roof_and_hoju(bm_stone, z_eave, roof_r, roof_h, upturn=0.06, warabite_r=0.036):
    """Sculpt a genuine curved hexagonal Japanese pagoda stone roof (kasa)
    with concave hipped slopes, 6 raised hip ridge ribs (kudari-mune),
    curled corner scrolls (warabite), lotus-petal collar (ukebana), and hoju finial."""
    # Concave sweeping hexagonal roof shell
    n_rings = 9
    n_seg = 24  # 4 subdivisions per hex side so hips are crisp & slopes smoothly curve
    rings = []
    # Top surface from crown down to upturned eave, then underside lip back in
    slope_t = [i / float(n_rings - 1) for i in range(n_rings)]
    prof_pts = []
    for t in slope_t:
        r_base = 0.11 + (roof_r - 0.11) * t
        # Concave pagoda sweep with corner upturn at outer edge
        z_base = z_eave + roof_h * ((1.0 - t) ** 1.55) + upturn * (t ** 3.5)
        prof_pts.append((r_base, z_base, t, True))
    # Outer vertical eave fascia & recessed underside drip return
    prof_pts.append((roof_r, z_eave + upturn - 0.055, 1.0, True))
    prof_pts.append((roof_r * 0.84, z_eave - 0.015, 0.84, False))
    prof_pts.append((roof_r * 0.44, z_eave + 0.025, 0.44, False))

    for r_b, z_b, t_val, is_top in prof_pts:
        ring = []
        for s in range(n_seg):
            ang = 2.0 * math.pi * s / n_seg + math.pi / 6.0
            # Exact hexagonal distance factor along angle
            sec = ((ang - math.pi / 6.0) % (math.pi / 3.0)) - math.pi / 6.0
            # Peak sharply along the 6 hex corners (sec == ±pi/6)
            hex_f = math.cos(math.pi / 6.0) / max(0.5, math.cos(sec))
            # Corner lift accentuates upturned pagoda eaves at the 6 vertices!
            corner_prox = max(0.0, (abs(sec) / (math.pi / 6.0)) ** 3.0)
            r_eff = r_b * (0.94 + 0.14 * hex_f)
            z_eff = z_b + (upturn * 0.72 * corner_prox * (t_val ** 2.0) if is_top else 0.0)
            ring.append(Vector((r_eff * math.cos(ang), r_eff * math.sin(ang), z_eff)))
        rings.append(ring)
    loft_rings(bm_stone, rings, closed_u=True, cap_start=True, cap_end=True, uv_v_scale=1.2)

    # 6 Sculpted raised corner hip ribs (kudari-mune) + curled Warabite corner scrolls!
    for s in range(6):
        ang = s * math.pi / 3.0 + math.pi / 6.0
        dir_xy = Vector((math.cos(ang), math.sin(ang), 0.0))
        perp_xy = Vector((-math.sin(ang), math.cos(ang), 0.0))
        rib_pts = []
        for i in range(8):
            t = i / 7.0
            r_p = (0.11 + (roof_r - 0.11) * t) * 1.095
            z_p = z_eave + roof_h * ((1.0 - t) ** 1.55) + upturn * (t ** 3.5) + upturn * 0.72 * (t ** 2.0) + 0.016
            rib_pts.append(dir_xy * r_p + Vector((0, 0, z_p)))

        frames = compute_bishop_frames(rib_pts)
        rib_rings = []
        for i, p in enumerate(rib_pts):
            t = i / 7.0
            rw = 0.022 + 0.012 * t
            rh = 0.024 + 0.010 * t
            _, b_v, u_v = frames[i]
            rib_rings.append([
                p + b_v * (-rw) + u_v * (-rh * 0.4),
                p + b_v * (rw) + u_v * (-rh * 0.4),
                p + b_v * (rw * 0.75) + u_v * (rh),
                p + b_v * (-rw * 0.75) + u_v * (rh),
            ])
        loft_rings(bm_stone, rib_rings, closed_u=True, cap_start=True, cap_end=True)

        # Curled Warabite scroll boss at the upturned corner tip
        tip = rib_pts[-1] + dir_xy * 0.015 + Vector((0, 0, 0.012))
        scroll_prof = [
            (warabite_r * 0.55, -0.026),
            (warabite_r * 1.00, -0.018),
            (warabite_r * 1.00, 0.018),
            (warabite_r * 0.55, 0.026),
        ]
        # Lathe scroll sideways along perp_xy!
        s_rings = []
        for rr, off_p in scroll_prof:
            ring = []
            for k in range(10):
                ka = 2 * math.pi * k / 10.0
                ring.append(tip + perp_xy * off_p + dir_xy * (rr * math.cos(ka)) + Vector((0, 0, rr * math.sin(ka))))
            s_rings.append(ring)
        loft_rings(bm_stone, s_rings, closed_u=True, cap_start=True, cap_end=True)

    # Lotus-petal finial seat (ukebana) + pointed sacred jewel bud (hoju)
    z_crown = z_eave + roof_h - 0.01
    hoju_prof = [
        (0.135, z_crown + 0.00),
        (0.155, z_crown + 0.032),
        (0.115, z_crown + 0.055),
        (0.068, z_crown + 0.072),
        (0.088, z_crown + 0.115),
        (0.078, z_crown + 0.155),
        (0.044, z_crown + 0.195),
        (0.016, z_crown + 0.228),
        (0.002, z_crown + 0.248),
    ]
    def lotus_mod(rad, z, ang, idx):
        if idx in (1, 2):
            return rad * (1.0 + 0.08 * abs(math.cos(ang * 3.0)))
        return rad

    add_lathe_to_bm(bm_stone, hoju_prof, n_seg=18, cap_bot=True, cap_top=True, radius_mod_fn=lotus_mod)


def _add_lotus_chudai(bm_stone, z_bot, z_top, r_bot, r_top):
    """Sculpt a flared hexagonal middle lotus-petal platform (chudai) with flush,
    authentically carved relief upturned lotus petals hugging the flared stone wall
    (ZERO downward poking spikes!)."""
    h = z_top - z_bot
    prof = [
        (r_bot, z_bot),
        (r_bot + (r_top - r_bot) * 0.22, z_bot + h * 0.16),
        (r_bot + (r_top - r_bot) * 0.56, z_bot + h * 0.42),
        (r_top * 0.94, z_bot + h * 0.68),
        (r_top, z_bot + h * 0.82),
        (r_top * 0.985, z_top),
        (r_top * 0.82, z_top),
    ]
    def hex_lotus(rad, z, ang, idx):
        sec = ((ang - math.pi / 6.0) % (math.pi / 3.0)) - math.pi / 6.0
        hf = math.cos(math.pi / 6.0) / max(0.5, math.cos(sec))
        # Subtle carved lotus-petal relief scallops embossed directly into the flared stone curve!
        if idx in (1, 2, 3):
            petal_bulge = 1.0 + 0.085 * (abs(math.sin(ang * 6.0)) ** 0.65)
        elif idx == 4:
            petal_bulge = 1.0 + 0.035 * (abs(math.sin(ang * 6.0)) ** 0.65)
        else:
            petal_bulge = 1.0
        return rad * (0.94 + 0.085 * hf) * petal_bulge

    add_lathe_to_bm(bm_stone, prof, n_seg=36, phase=math.pi / 6.0, cap_bot=True, cap_top=True, radius_mod_fn=hex_lotus)


def _build_flame_core(z_base, h=0.14):
    """Build glowing interior candle/oil-wick flame core inside the stone firebox."""
    bm = bmesh.new()
    prof = [
        (0.052, z_base),
        (0.058, z_base + 0.022),
        (0.036, z_base + 0.035),
        (0.042, z_base + 0.065),
        (0.034, z_base + 0.105),
        (0.016, z_base + h * 0.88),
        (0.002, z_base + h),
    ]
    add_lathe_to_bm(bm, prof, n_seg=14, cap_bot=True, cap_top=True)
    return bmesh_to_obj("Lantern_Flame_Core", bm, "lantern_flame_core", smooth_angle_deg=None)


def build_stone_lantern_yukimi():
    """Traditional Yukimi-doro ("snow-viewing") stone lantern (~1.46m tall x 1.16m wide)."""
    bm_stone = bmesh.new()
    bm_moss = bmesh.new()

    # 1. Three gracefully curved arched stone legs (ashi) on a wide tripod stance
    for k in range(3):
        a = k * (2.0 * math.pi / 3.0) - math.pi / 2.0
        dir_xy = Vector((math.cos(a), math.sin(a), 0.0))
        leg_pts = [
            dir_xy * 0.37 + Vector((0, 0, 0.00)),
            dir_xy * 0.35 + Vector((0, 0, 0.11)),
            dir_xy * 0.29 + Vector((0, 0, 0.24)),
            dir_xy * 0.20 + Vector((0, 0, 0.35)),
            dir_xy * 0.11 + Vector((0, 0, 0.41)),
        ]
        frames = compute_bishop_frames(leg_pts)
        leg_rings = []
        # Octagonal beveled stone leg cross-section tapering gently toward hub
        for i, p in enumerate(leg_pts):
            t = i / float(len(leg_pts) - 1)
            rx = 0.068 * (1.0 - 0.15 * t)
            ry = 0.056 * (1.0 - 0.12 * t)
            _, b_v, u_v = frames[i]
            ring = []
            for s in range(8):
                sa = 2 * math.pi * s / 8.0 + math.pi / 8.0
                ring.append(p + b_v * (rx * math.cos(sa)) + u_v * (ry * math.sin(sa)))
            leg_rings.append(ring)
        loft_rings(bm_stone, leg_rings, closed_u=True, cap_start=True, cap_end=True)

        # Broad flat granite footpad under each leg
        foot_prof = [(0.105, 0.00), (0.098, 0.042), (0.072, 0.068)]
        add_lathe_to_bm(bm_stone, foot_prof, n_seg=10, center=dir_xy * 0.37, cap_bot=True, cap_top=True)

        # Moss cushion around leg base
        add_moss_patch_bm(bm_moss, dir_xy * 0.33 + Vector((0, 0, 0.055)), (0.085, 0.072), 0.035, seed=10 + k)

    # Central 3-way stone collar hub uniting the arched legs under the Chudai
    add_lathe_to_bm(bm_stone, [(0.145, 0.35), (0.195, 0.41), (0.215, 0.45)], n_seg=18, cap_bot=True, cap_top=True)

    # 2. Hexagonal lotus-petal middle platform (Chudai)
    _add_lotus_chudai(bm_stone, z_bot=0.42, z_top=0.60, r_bot=0.20, r_top=0.335)

    # 3. Hollowed pierced hexagonal firebox (Hibukuro) with sun/moon/lattice cutouts
    _build_pierced_hex_hibukuro(bm_stone, z_bot=0.59, z_top=0.92, rad=0.225, pillar_r=0.025)

    # 4. Wide sweeping umbrella pagoda roof (Kasa) + lotus hoju finial
    _add_hex_pagoda_roof_and_hoju(bm_stone, z_eave=0.90, roof_r=0.56, roof_h=0.31, upturn=0.058, warabite_r=0.036)

    # Organic weathered granite displacement (locking foot bottoms cleanly at Z=0)
    displace_bm_stone(bm_stone, scale=8.5, strength=0.0085, octaves=3, seed_offset=Vector((3.1, 1.4, 7.2)), z_lock_min=0.025)

    # Organic creeping Kyoto moss cushions along shaded roof valleys & platform ledges
    for k in range(6):
        a = k * (math.pi / 3.0) + 0.06
        d_xy = Vector((math.cos(a), math.sin(a), 0.0))
        if k in (0, 2, 3, 5):
            r_m = 0.34 + 0.04 * (k % 2)
            p_m = d_xy * r_m + Vector((0, 0, 0.995))
            n_m = (d_xy * 0.42 + Vector((0, 0, 1.0))).normalized()
            add_moss_patch_bm(bm_moss, p_m, (0.14, 0.09), 0.032, normal=n_m, seed=100 + k)
        if k in (1, 4):
            p_c = d_xy * 0.285 + Vector((0, 0, 0.595))
            add_moss_patch_bm(bm_moss, p_c, (0.075, 0.055), 0.024, seed=200 + k)

    obj_stone = bmesh_to_obj("Yukimi_Granite", bm_stone, "lantern_granite", smooth_angle_deg=44.0)
    add_weighted_normal(obj_stone)
    obj_moss = bmesh_to_obj("Yukimi_Moss", bm_moss, "lantern_moss", smooth_angle_deg=None)
    obj_flame = _build_flame_core(z_base=0.635, h=0.15)
    return [obj_stone, obj_moss, obj_flame]


def build_stone_lantern_kasuga():
    """Traditional tall Kasuga-doro pedestal stone lantern (~2.34m tall x 0.88m wide)."""
    bm_stone = bmesh.new()
    bm_moss = bmesh.new()

    def hex_factor(ang):
        sec = ((ang - math.pi / 6.0) % (math.pi / 3.0)) - math.pi / 6.0
        return math.cos(math.pi / 6.0) / max(0.5, math.cos(sec))

    # 1. Stepped hexagonal stone pedestal plinth (Kiso, z = 0..0.38m)
    kiso_prof = [
        (0.39, 0.00),
        (0.39, 0.055),
        (0.365, 0.085),
        (0.335, 0.105),
        (0.320, 0.215),
        (0.338, 0.245),
        (0.280, 0.295),
        (0.220, 0.345),
        (0.175, 0.385),
    ]
    add_lathe_to_bm(
        bm_stone, kiso_prof, n_seg=24, phase=math.pi / 6.0, cap_bot=True, cap_top=True,
        radius_mod_fn=lambda rad, z, ang, idx: rad * (0.93 + 0.09 * hex_factor(ang)) * (1.0 + (0.045 * abs(math.sin(ang * 6.0)) if idx in (6, 7) else 0.0)),
    )

    # 2. Tall cylindrical-entasis stone shaft (Sao, z = 0.37..1.20m) with central Fushi collar band!
    sao_prof = [
        (0.165, 0.37),
        (0.148, 0.42),
        (0.138, 0.56),
        (0.132, 0.72),
        (0.154, 0.755),  # central carved fushi ring
        (0.158, 0.785),
        (0.154, 0.815),
        (0.128, 0.845),
        (0.122, 1.04),
        (0.120, 1.14),
        (0.142, 1.18),
        (0.155, 1.21),
    ]
    add_lathe_to_bm(bm_stone, sao_prof, n_seg=20, cap_bot=True, cap_top=True)

    # 3. Hexagonal lotus-petal middle platform (Chudai, z = 1.19..1.43m)
    _add_lotus_chudai(bm_stone, z_bot=1.19, z_top=1.43, r_bot=0.148, r_top=0.315)

    # 4. Hollowed pierced hexagonal stone firebox (Hibukuro, z = 1.42..1.79m)
    _build_pierced_hex_hibukuro(bm_stone, z_bot=1.42, z_top=1.79, rad=0.228, pillar_r=0.025)

    # 5. Tall steeper curved hexagonal pagoda roof (Kasa) + pronounced Warabite scrolls + Hoju finial
    _add_hex_pagoda_roof_and_hoju(bm_stone, z_eave=1.77, roof_r=0.44, roof_h=0.33, upturn=0.068, warabite_r=0.038)

    # Subtle weathered granite surface displacement
    displace_bm_stone(bm_stone, scale=8.0, strength=0.008, octaves=3, seed_offset=Vector((8.4, -2.2, 4.7)), z_lock_min=0.025)

    # Organic Kyoto velvet moss cushions on plinth ledge, chudai rim, and roof valleys
    for k in range(6):
        a = k * (math.pi / 3.0) + 0.12
        d_xy = Vector((math.cos(a), math.sin(a), 0.0))
        if k in (0, 2, 4):
            add_moss_patch_bm(bm_moss, d_xy * 0.28 + Vector((0, 0, 1.88)), (0.11, 0.08), 0.028, normal=(d_xy * 0.55 + Vector((0, 0, 1))).normalized(), seed=300 + k)
        if k in (1, 3, 5):
            add_moss_patch_bm(bm_moss, d_xy * 0.32 + Vector((0, 0, 0.25)), (0.095, 0.065), 0.028, seed=400 + k)
        if k in (0, 3):
            add_moss_patch_bm(bm_moss, d_xy * 0.265 + Vector((0, 0, 1.425)), (0.072, 0.052), 0.022, seed=500 + k)

    obj_stone = bmesh_to_obj("Kasuga_Granite", bm_stone, "lantern_granite", smooth_angle_deg=44.0)
    add_weighted_normal(obj_stone)
    obj_moss = bmesh_to_obj("Kasuga_Moss", bm_moss, "lantern_moss", smooth_angle_deg=None)
    obj_flame = _build_flame_core(z_base=1.465, h=0.16)
    return [obj_stone, obj_moss, obj_flame]


# ===========================================================================
# 4. KAWARA ROOF EAVE BAY (4.0m seamless modular Kyoto eave, ~8K–12K tris)
# ===========================================================================
def build_kawara_roof_eave():
    """Authentic 4.0m wide modular Kyoto timber roof eave bay:
    curved overhanging rafters (taruki), purlins, stepped eave brackets,
    6 overlapping courses of concave pan tiles (hiragawara) + half-round
    cover tiles (marugawara) + circular stamped eave end-caps (nokimarugawara)."""
    bm_wood = bmesh.new()
    bm_tile = bmesh.new()
    bm_moss = bmesh.new()

    bay_w = 4.00  # Exact seamless tiling width: X in [-2.00, +2.00]
    n_cols = 16   # 16 tile columns @ 0.25m exact pitch!
    pitch = bay_w / float(n_cols)
    run_depth = 2.16  # Y from -1.08 (front drip edge) to +1.08 (back wall top)

    def roof_z(s):
        """Authentic Kyoto concave terimukuri roof height curve.
        s = 0 at front eave drip edge (Y = -1.08), s = run_depth at upper back (Y = +1.08)."""
        u = s / run_depth
        return 0.24 + 0.60 * u + 0.22 * (u * u) + 0.04 * (u * u * u)

    def roof_y(s):
        return -run_depth * 0.5 + s

    def roof_slope_angle(s):
        ds = 0.01
        return math.atan2(roof_z(s + ds) - roof_z(s - ds), 2 * ds)

    # --- A. Timber Understructure (Cedar Dark) ---
    # Back structural header beam (keta) & mid-eave purlin (moya)
    add_beveled_box_bm(bm_wood, Vector((0.0, roof_y(1.88), roof_z(1.88) - 0.26)), (bay_w, 0.20, 0.22), bevel_w=0.008, bevel_segs=1)
    add_beveled_box_bm(bm_wood, Vector((0.0, roof_y(0.95), roof_z(0.95) - 0.16)), (bay_w, 0.15, 0.16), bevel_w=0.007, bevel_segs=1)

    # Two stepped Kyoto cantilevered eave bracket assemblies (tokyō / hijiki + masu) at X = ±1.0m
    for bx in (-1.0, 1.0):
        # Lower bearing block (daito) seated cleanly at Z = 0..0.14
        add_beveled_box_bm(bm_wood, Vector((bx, roof_y(1.55), 0.08)), (0.24, 0.24, 0.16), bevel_w=0.010, bevel_segs=2)
        # Main cantilevered bracket arm (ude-gi / hijiki) reaching forward under the purlin
        add_beveled_box_bm(bm_wood, Vector((bx, roof_y(1.22), 0.23)), (0.14, 1.05, 0.15), rot_euler=(math.radians(10), 0, 0), bevel_w=0.008, bevel_segs=2)
        # Upper stepped bearing blocks (makito) supporting purlin & rear header
        add_beveled_box_bm(bm_wood, Vector((bx, roof_y(0.95), 0.34)), (0.18, 0.18, 0.10), bevel_w=0.007, bevel_segs=1)
        add_beveled_box_bm(bm_wood, Vector((bx, roof_y(1.68), 0.44)), (0.20, 0.20, 0.12), bevel_w=0.007, bevel_segs=1)

    # 16 Exposed curved overhanging cedar rafters (taruki) aligned with tile pitch
    rafter_w = 0.064
    rafter_h = 0.088
    n_r_seg = 9
    for i in range(n_cols):
        rx = -bay_w * 0.5 + (i + 0.5) * pitch
        rings = []
        for j in range(n_r_seg):
            s = -0.06 + (run_depth + 0.08) * (j / float(n_r_seg - 1))
            yc = roof_y(s)
            zc = roof_z(s) - 0.078
            ang = roof_slope_angle(max(0.0, min(run_depth, s)))
            nz = Vector((0, -math.sin(ang), math.cos(ang)))
            # Slightly chamfered rectangular rafter profile
            hw, hh = rafter_w * 0.5, rafter_h * 0.5
            pts = [
                Vector((rx - hw, yc, zc)) - nz * hh,
                Vector((rx + hw, yc, zc)) - nz * hh,
                Vector((rx + hw, yc, zc)) + nz * hh,
                Vector((rx - hw, yc, zc)) + nz * hh,
            ]
            rings.append(pts)
        loft_rings(bm_wood, rings, closed_u=True, cap_start=True, cap_end=True, uv_v_scale=0.6)

    # Upturned front fascia board (kayaoi) & roof sheathing deck (noji-ita)
    s_front = 0.12
    ang_f = roof_slope_angle(s_front)
    add_beveled_box_bm(
        bm_wood,
        Vector((0.0, roof_y(s_front), roof_z(s_front) - 0.028)),
        (bay_w, 0.055, 0.095),
        rot_euler=(ang_f, 0.0, 0.0),
        bevel_w=0.005,
        bevel_segs=1,
    )

    # Continuous curved roof deck planking (noji-ita) sitting cleanly atop rafters
    deck_rings = []
    for j in range(8):
        s = 0.02 + (run_depth - 0.02) * (j / 7.0)
        yc = roof_y(s)
        zc = roof_z(s) - 0.016
        ang = roof_slope_angle(s)
        nz = Vector((0, -math.sin(ang), math.cos(ang)))
        deck_rings.append([
            Vector((-bay_w * 0.5, yc, zc)) - nz * 0.015,
            Vector((bay_w * 0.5, yc, zc)) - nz * 0.015,
            Vector((bay_w * 0.5, yc, zc)) + nz * 0.015,
            Vector((-bay_w * 0.5, yc, zc)) + nz * 0.015,
        ])
    loft_rings(bm_wood, deck_rings, closed_u=True, cap_start=True, cap_end=True)

    # --- B. Real Curved Interlocking Kawara Ceramic Roof Tiles (6 Shingled Courses, ~10K tris total!) ---
    n_courses = 6
    course_len = run_depth / float(n_courses)
    overlap = 0.052

    # 1. Concave Broad Pan Tiles (Hiragawara) across 16 columns x 6 stepped courses
    # Place 16 pan troughs centered at -2.0 + (col + 0.5)*pitch AND 16 cover tiles centered symmetrically inside [-2.0, +2.0]
    # Wait: to tile seamlessly across [-2.0, +2.0] with zero protrusion past ±2.0, put 16 marugawara centered at -1.875 + col*0.25
    # and 15 full pan troughs between them + 2 clean half-pan troughs at -2.0..-1.875 and +1.875..+2.0!
    pan_u_samples = 5  # smooth concave trough arc (single visible top skin + folded stepped front drip lip!)
    pan_centers = []
    for col in range(n_cols - 1):
        pan_centers.append((-bay_w * 0.5 + (col + 1.0) * pitch, -1.0, 1.0))  # full pan [-1..+1]
    # Left & right half-pans cleanly bounded at X = ±2.000m for 100% seamless tiling!
    pan_centers.append((-bay_w * 0.5, 0.0, 1.0))
    pan_centers.append((bay_w * 0.5, -1.0, 0.0))

    pan_half_w = pitch * 0.48
    for cx, u_lo, u_hi in pan_centers:
        n_u = pan_u_samples if (u_hi - u_lo) > 1.5 else 3
        for crs in range(n_courses):
            s0 = crs * course_len - 0.042
            s1 = (crs + 1) * course_len + overlap
            # 3 rings: front stepped overlap lip underside -> front top edge -> rear tucked edge (zero hidden bottom!)
            rings = []
            # Ring 0: bottom of front overlap lip (visible stepped shingle shadow edge!)
            ang0 = roof_slope_angle(max(0.0, min(run_depth, s0)))
            nz0 = Vector((0, -math.sin(ang0), math.cos(ang0)))
            lip_drop = 0.046 if crs == 0 else 0.022
            ring_lip = []
            for iu in range(n_u):
                u = u_lo + (u_hi - u_lo) * (iu / float(n_u - 1))
                z_dish = 0.028 * (u * u)
                scallop = (0.012 * (1.0 - u * u)) if crs == 0 else 0.0
                ring_lip.append(Vector((cx + u * pan_half_w, roof_y(s0), roof_z(s0) + 0.042)) + nz0 * (z_dish - lip_drop - scallop))
            rings.append(ring_lip)

            # Rings 1..2: top concave ceramic face climbing smoothly up the roof curve
            for k in (0, 1):
                t = float(k)
                s = s0 + (s1 - s0) * t
                yc = roof_y(s)
                z_step = 0.024 * (1.0 - t)
                zc = roof_z(s) + 0.018 + z_step
                ang = roof_slope_angle(max(0.0, min(run_depth, s)))
                nz = Vector((0, -math.sin(ang), math.cos(ang)))
                ring_top = []
                for iu in range(n_u):
                    u = u_lo + (u_hi - u_lo) * (iu / float(n_u - 1))
                    z_dish = 0.028 * (u * u)
                    ring_top.append(Vector((cx + u * pan_half_w, yc, zc)) + nz * (z_dish + 0.014))
                rings.append(ring_top)

            loft_rings(bm_tile, rings, closed_u=False, cap_start=False, cap_end=False, uv_v_scale=1.5)

    # 2. Interlocking Half-Round Cover Ridge Tiles (Marugawara) — 16 full symmetric columns inside [-2.00, +2.00]!
    maru_r = 0.056
    maru_u_segs = 7
    for col in range(n_cols):
        mx = -bay_w * 0.5 + (col + 0.5) * pitch  # X = -1.875 .. +1.875 -> 100% bounded inside [-2.00, +2.00]!
        for crs in range(n_courses):
            s0 = crs * course_len - 0.038
            s1 = (crs + 1) * course_len + overlap
            rings = []
            # Ring 0: small tucked front collar bevel (creates crisp overlapping tile step line!)
            ang0 = roof_slope_angle(max(0.0, min(run_depth, s0)))
            nz0 = Vector((0, -math.sin(ang0), math.cos(ang0)))
            zc0 = roof_z(s0) + 0.064
            ring_collar = []
            for iu in range(maru_u_segs):
                th = math.pi * iu / float(maru_u_segs - 1)
                ring_collar.append(Vector((mx + (maru_r - 0.012) * math.cos(th), roof_y(s0 - 0.004), zc0)) + nz0 * ((maru_r - 0.012) * math.sin(th)))
            rings.append(ring_collar)

            # Rings 1..2: visible outer half-round ceramic barrel arch stepping up the curved slope!
            for k in (0, 1):
                t = float(k)
                s = s0 + (s1 - s0) * t
                yc = roof_y(s)
                r_eff = maru_r * (1.0 - 0.09 * t)
                z_step = 0.022 * (1.0 - t)
                zc = roof_z(s) + 0.044 + z_step
                ang = roof_slope_angle(max(0.0, min(run_depth, s)))
                nz = Vector((0, -math.sin(ang), math.cos(ang)))
                out_arc = []
                for iu in range(maru_u_segs):
                    th = math.pi * iu / float(maru_u_segs - 1)
                    out_arc.append(Vector((mx + r_eff * math.cos(th), yc, zc)) + nz * (r_eff * math.sin(th)))
                rings.append(out_arc)

            loft_rings(bm_tile, rings, closed_u=False, cap_start=False, cap_end=False, uv_v_scale=1.5)

        # 3. Circular Stamped Eave End-Cap (Nokimarugawara) with raised rim & embossed Kyoto crest!
        cap_c = Vector((mx, roof_y(-0.042), roof_z(0.0) + 0.066))
        cap_prof = [
            (maru_r * 1.12, 0.020),
            (maru_r * 1.14, 0.000),
            (maru_r * 1.06, -0.016),  # raised stamped outer ceramic rim
            (maru_r * 0.80, -0.016),
            (maru_r * 0.76, -0.004),  # recessed medallion field
            (maru_r * 0.44, -0.004),
            (maru_r * 0.36, -0.014),  # embossed traditional center crest boss!
            (maru_r * 0.06, -0.015),
        ]
        ang0 = roof_slope_angle(0.0) * 0.45
        m_cap = Matrix.Translation(cap_c) @ Euler((ang0, 0, 0), "XYZ").to_matrix().to_4x4()
        c_rings = []
        n_cseg = 12
        for rr, dy in cap_prof:
            ring = []
            for s_i in range(n_cseg):
                ca = 2 * math.pi * s_i / n_cseg
                # Subtle 3-lobed tomoe relief wave on inner crest ring
                r_mod = rr * (1.0 + 0.14 * math.sin(ca * 3.0)) if rr < maru_r * 0.50 else rr
                ring.append(m_cap @ Vector((r_mod * math.cos(ca), dy, r_mod * math.sin(ca))))
            c_rings.append(ring)
        loft_rings(bm_tile, c_rings, closed_u=True, cap_start=True, cap_end=True)

    # --- C. Organic Kyoto Roof Moss Tufts in Shaded Tile Troughs & Seams ---
    rng_m = random.Random(773)
    for m_i in range(14):
        col = rng_m.randint(0, n_cols - 1)
        crs = rng_m.choice([0, 0, 1, 1, 2, 3])
        mx = -bay_w * 0.5 + (col + 0.5) * pitch + rng_m.uniform(-0.04, 0.04)
        ms = crs * course_len + rng_m.uniform(0.02, 0.16)
        ang = roof_slope_angle(max(0.0, min(run_depth, ms)))
        nrm = Vector((0, -math.sin(ang), math.cos(ang)))
        pos = Vector((mx, roof_y(ms), roof_z(ms) + 0.048))
        add_moss_patch_bm(bm_moss, pos, (rng_m.uniform(0.055, 0.105), rng_m.uniform(0.065, 0.125)), rng_m.uniform(0.022, 0.040), normal=nrm, seed=800 + m_i, subdivisions=2)

    obj_wood = bmesh_to_obj("Kawara_Cedar_Structure", bm_wood, "cedar_dark", smooth_angle_deg=36.0)
    add_weighted_normal(obj_wood)
    obj_tile = bmesh_to_obj("Kawara_Ceramic_Tiles", bm_tile, "kawara_tile", smooth_angle_deg=44.0)
    add_weighted_normal(obj_tile)
    obj_moss = bmesh_to_obj("Kawara_Roof_Moss", bm_moss, "roof_moss", smooth_angle_deg=None)
    return [obj_wood, obj_tile, obj_moss]


# ===========================================================================
# 5A. HINOKI BUCKET (Oke, ~2.8K–4K tris)
# ===========================================================================
def build_hinoki_bucket():
    """Tapered slatted Japanese cypress bath bucket (oke) with 18 individually
    beveled wood staves, recessed planked bottom, side finger-grip cutouts,
    and twin hammered copper hoops with lap joints & raised rivets."""
    bm_wood = bmesh.new()
    bm_copper = bmesh.new()

    n_staves = 18
    r_bot = 0.106
    r_top = 0.126
    h_bucket = 0.215
    wall_t = 0.0135
    dtheta = 2.0 * math.pi / n_staves

    # 1. 18 Individual Beveled Vertical Cypress Staves with Sculpted Side Finger-Grip Cutouts!
    for i in range(n_staves):
        a_mid = i * dtheta
        a0 = a_mid - dtheta * 0.488  # crisp subtle 2.4% V-joint seam between staves!
        a1 = a_mid + dtheta * 0.488

        # Opposing staves at i=0 and i=9 (X = ±r) feature authentic scalloped U-notch finger-grip cutouts
        # flanked by gently rising curved shoulder staves (i=1,17 and i=8,10)!
        is_grip = i in (0, 9)
        is_grip_neighbor = i in (1, 17, 8, 10)

        if is_grip:
            # Lowered smoothly-beveled thumb/finger-grip cutout notch flush with the stave arc!
            z_levels = [0.00, 0.008, 0.145, 0.168, 0.178, 0.184]
        elif is_grip_neighbor:
            z_levels = [0.00, 0.008, 0.160, 0.190, 0.214, h_bucket + 0.006]
        else:
            z_levels = [0.00, 0.008, 0.160, 0.188, 0.208, h_bucket]

        rings = []
        for iz, z in enumerate(z_levels):
            ro = r_bot + (r_top - r_bot) * (z / h_bucket)
            ri = ro - wall_t
            cham = 0.0024 if iz in (0, len(z_levels) - 1) else 0.0
            ro_e = ro - cham
            ri_e = ri + cham
            # On the grip stave top edge, dip the center gently for an organic curved finger cradle
            z_mid_dip = -0.008 if (is_grip and iz == len(z_levels) - 1) else 0.0

            ac0 = a0 + 0.012
            ac1 = a1 - 0.012
            pts = [
                Vector((ro_e * math.cos(ac0), ro_e * math.sin(ac0), z)),
                Vector((ro_e * math.cos(a_mid), ro_e * math.sin(a_mid), z + z_mid_dip)),
                Vector((ro_e * math.cos(ac1), ro_e * math.sin(ac1), z)),
                Vector(((ro_e - 0.002) * math.cos(a1), (ro_e - 0.002) * math.sin(a1), z)),
                Vector(((ri_e + 0.002) * math.cos(a1), (ri_e + 0.002) * math.sin(a1), z)),
                Vector((ri_e * math.cos(ac1), ri_e * math.sin(ac1), z)),
                Vector((ri_e * math.cos(a_mid), ri_e * math.sin(a_mid), z + z_mid_dip)),
                Vector((ri_e * math.cos(ac0), ri_e * math.sin(ac0), z)),
                Vector(((ri_e + 0.002) * math.cos(a0), (ri_e + 0.002) * math.sin(a0), z)),
                Vector(((ro_e - 0.002) * math.cos(a0), (ro_e - 0.002) * math.sin(a0), z)),
            ]
            rings.append(pts)
        loft_rings(bm_wood, rings, closed_u=True, cap_start=True, cap_end=True, uv_v_scale=3.0)

        # On the grip stave, sculpt a smooth curved top wooden handle bridge arching gracefully over the finger cutout!
        if is_grip:
            bridge_rings = []
            for k in range(7):
                t = -1.0 + 2.0 * k / 6.0  # -1..+1 across stave width
                a_b = a_mid + t * (dtheta * 0.72)
                z_arch = h_bucket + 0.006 + 0.016 * (1.0 - t * t)
                ro_b = r_bot + (r_top - r_bot) * (z_arch / h_bucket)
                ri_b = ro_b - wall_t * 0.92
                th_b = 0.015 * (1.0 - 0.15 * t * t)
                ca, sa = math.cos(a_b), math.sin(a_b)
                bridge_rings.append([
                    Vector((ro_b * ca, ro_b * sa, z_arch - th_b * 0.5)),
                    Vector((ro_b * ca, ro_b * sa, z_arch + th_b * 0.5)),
                    Vector(((ro_b - 0.003) * ca, (ro_b - 0.003) * sa, z_arch + th_b * 0.65)),
                    Vector(((ri_b + 0.003) * ca, (ri_b + 0.003) * sa, z_arch + th_b * 0.65)),
                    Vector((ri_b * ca, ri_b * sa, z_arch + th_b * 0.5)),
                    Vector((ri_b * ca, ri_b * sa, z_arch - th_b * 0.5)),
                    Vector(((ri_b + 0.003) * ca, (ri_b + 0.003) * sa, z_arch - th_b * 0.65)),
                    Vector(((ro_b - 0.003) * ca, (ro_b - 0.003) * sa, z_arch - th_b * 0.65)),
                ])
            loft_rings(bm_wood, bridge_rings, closed_u=True, cap_start=True, cap_end=True)

    # 2. Recessed Planked Wooden Floor seated 2.4cm up from base skirt
    z_floor = 0.024
    floor_thk = 0.015
    r_floor = r_bot + (r_top - r_bot) * (z_floor / h_bucket) - wall_t * 0.65
    add_lathe_to_bm(
        bm_wood,
        [(r_floor, z_floor), (r_floor, z_floor + floor_thk)],
        n_seg=24, cap_bot=True, cap_top=True,
    )
    # Subtle plank seam beads inside the recessed bottom
    for px in (-0.048, 0.0, 0.048):
        half_len = math.sqrt(max(0.0001, (r_floor - 0.006) ** 2 - px * px))
        add_beveled_box_bm(bm_wood, Vector((px, 0.0, z_floor + floor_thk + 0.001)), (0.044, half_len * 1.92, 0.003), bevel_w=0.0012, bevel_segs=1)

    # 3. Twin Hammered Copper Hoops with Overlapping Lap Joints & Raised Rivets
    hoop_specs = [(0.046, 0.019), (0.148, 0.019)]
    for hz_bot, hh in hoop_specs:
        hz_top = hz_bot + hh
        r0 = r_bot + (r_top - r_bot) * (hz_bot / h_bucket) + 0.0008
        r1 = r_bot + (r_top - r_bot) * (hz_top / h_bucket) + 0.0008
        t_band = 0.0032
        prof = [
            (r0, hz_bot),
            (r0 + t_band * 0.7, hz_bot),
            (r0 + t_band, hz_bot + 0.0025),
            (r1 + t_band, hz_top - 0.0025),
            (r1 + t_band * 0.7, hz_top),
            (r1, hz_top),
        ]
        # Subtle hammered copper dimple micro-modulation!
        add_lathe_to_bm(
            bm_copper, prof, n_seg=42, cap_bot=False, cap_top=False,
            radius_mod_fn=lambda rad, z, ang, idx: rad + (0.00045 * math.sin(ang * 19.0 + z * 90.0) if idx in (2, 3) else 0.0),
        )
        # Overlapping lap-joint flange plate & 2 domed copper rivets at front-right (-65 deg)
        lap_a = math.radians(-62)
        rm = (r0 + r1) * 0.5 + t_band + 0.0012
        zm = (hz_bot + hz_top) * 0.5
        p_lap = Vector((rm * math.cos(lap_a), rm * math.sin(lap_a), zm))
        add_beveled_box_bm(bm_copper, p_lap, (0.0035, 0.028, hh * 1.02), rot_euler=(0, 0, lap_a), bevel_w=0.0009, bevel_segs=1)
        for da in (-0.06, 0.06):
            ra = lap_a + da
            p_riv = Vector(((rm + 0.002) * math.cos(ra), (rm + 0.002) * math.sin(ra), zm))
            bmesh.ops.create_icosphere(bm_copper, subdivisions=2, radius=0.0032, matrix=Matrix.Translation(p_riv))

    obj_wood = bmesh_to_obj("Hinoki_Bucket_Staves", bm_wood, "hinoki_wood", smooth_angle_deg=38.0)
    add_weighted_normal(obj_wood)
    obj_copper = bmesh_to_obj("Hinoki_Bucket_CopperHoops", bm_copper, "copper_band", smooth_angle_deg=42.0)
    add_weighted_normal(obj_copper)
    return [obj_wood, obj_copper]


# ===========================================================================
# 5B. HINOKI BATH STOOL (Koshikake, ~2.2K–3.4K tris)
# ===========================================================================
def build_hinoki_stool():
    """Traditional slatted Japanese hinoki wooden bath stool (koshikake) with
    5 chamfered top slats, arched side leg cutouts, and pegged through-tenon joinery."""
    bm = bmesh.new()

    seat_w = 0.34
    seat_d = 0.225
    stool_h = 0.260
    slat_thk = 0.020

    # 1. Five Chamfered Ergonomic Top Seat Slats with 5mm drainage gaps
    n_slats = 5
    gap = 0.0055
    slat_d = (seat_d - gap * (n_slats - 1)) / float(n_slats)
    for i in range(n_slats):
        sy = -seat_d * 0.5 + slat_d * 0.5 + i * (slat_d + gap)
        add_beveled_box_bm(
            bm,
            Vector((0.0, sy, stool_h - slat_thk * 0.5)),
            (seat_w, slat_d, slat_thk),
            bevel_w=0.0042,
            bevel_segs=2,
        )

    # 2. Twin Sculpted Splayed Side Legs with Graceful Arched Bottom Cutouts!
    leg_x_top = 0.118
    leg_splay = math.radians(6.5)
    leg_thk = 0.022
    leg_h = stool_h - slat_thk

    for side in (-1, 1):
        # Build arched side leg silhouette cleanly by extruding a precision 2D polygon with arched bottom cutout!
        # Local coordinates: u along Y (depth), v along Z (0 at ground -> leg_h at seat underside)
        half_d_bot = seat_d * 0.47
        half_d_top = seat_d * 0.435
        foot_w = 0.036
        arch_r = half_d_bot - foot_w
        arch_h = 0.072

        # Outer & arch contour points (CCW in Y-Z)
        poly_yz = [
            (-half_d_bot, 0.0),
            (-half_d_bot + foot_w, 0.0),
        ]
        # Graceful semicircular/elliptical Japanese arch cutout along bottom!
        n_arch = 11
        for k in range(1, n_arch):
            th = math.pi * (1.0 - k / float(n_arch))  # pi -> 0
            poly_yz.append((arch_r * math.cos(th), arch_h * math.sin(th)))
        poly_yz.extend([
            (half_d_bot - foot_w, 0.0),
            (half_d_bot, 0.0),
            # Subtle waist taper curving up to seat underside
            (half_d_bot * 0.96, leg_h * 0.45),
            (half_d_top, leg_h),
            (-half_d_top, leg_h),
            (-half_d_bot * 0.96, leg_h * 0.45),
        ])

        m_leg = (
            Matrix.Translation(Vector((side * leg_x_top, 0.0, leg_h)))
            @ Euler((0.0, -side * leg_splay, 0.0), "XYZ").to_matrix().to_4x4()
            @ Matrix.Translation(Vector((0.0, 0.0, -leg_h)))
        )

        # Build front & back faces of leg plank + side walls + clean bevel
        v_in = [bm.verts.new(m_leg @ Vector((-leg_thk * 0.5, y, z))) for (y, z) in poly_yz]
        v_out = [bm.verts.new(m_leg @ Vector((leg_thk * 0.5, y, z))) for (y, z) in poly_yz]
        f_in = bm.faces.new(list(reversed(v_in)))
        f_out = bm.faces.new(v_out)
        n_p = len(poly_yz)
        side_edges = []
        for k in range(n_p):
            kn = (k + 1) % n_p
            bm.faces.new((v_in[k], v_in[kn], v_out[kn], v_out[k]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        # Bevel the edges of this leg cleanly
        leg_verts = set(v_in + v_out)
        leg_edges = [e for e in bm.edges if e.verts[0] in leg_verts and e.verts[1] in leg_verts]
        bmesh.ops.bevel(bm, geom=leg_edges, offset=0.0032, segments=2, affect="EDGES", clamp_overlap=True)

    # 3. Upper Apron Rails & Lower Mortise-and-Tenon Cross-Stretchers with Protruding Pegged Tenons!
    for ay in (-0.068, 0.068):
        # Upper under-seat apron rail
        add_beveled_box_bm(bm, Vector((0.0, ay, stool_h - slat_thk - 0.024)), (leg_x_top * 2.0 + 0.015, 0.018, 0.044), bevel_w=0.003, bevel_segs=1)

    # Twin lower structural stretchers piercing through both splayed legs with protruding chamfered through-tenons + wooden pegs!
    z_str = 0.112
    x_at_str = leg_x_top + (leg_h - z_str) * math.sin(leg_splay)
    for sy in (-0.056, 0.056):
        # Main stretcher rail
        add_beveled_box_bm(bm, Vector((0.0, sy, z_str)), (x_at_str * 2.0, 0.020, 0.032), bevel_w=0.003, bevel_segs=1)
        # Protruding chamfered through-tenons visible outside both side legs!
        for side in (-1, 1):
            tx = side * (x_at_str + leg_thk * 0.55)
            add_beveled_box_bm(bm, Vector((tx, sy, z_str)), (0.022, 0.015, 0.022), bevel_w=0.0025, bevel_segs=2)
            # Contrasting angled wooden locking wedge peg (komisen) driven vertically through the tenon!
            add_beveled_box_bm(
                bm,
                Vector((tx + side * 0.004, sy, z_str)),
                (0.007, 0.007, 0.038),
                rot_euler=(0.0, side * 0.10, 0.0),
                bevel_w=0.0012,
                bevel_segs=1,
            )

    obj = bmesh_to_obj("Hinoki_Stool_Koshikake", bm, "hinoki_wood", smooth_angle_deg=38.0)
    add_weighted_normal(obj)
    return [obj]


# ===========================================================================
# 5C. TSUKUBAI WATER BASIN & BAMBOO KAKEHI SPOUT (~5K–7.5K tris)
# ===========================================================================
def build_tsukubai_kakehi():
    """Hand-carved river-boulder Tsukubai stone water basin with hollowed bowl,
    resting bamboo ladle (hishaku), upright split bamboo post, angled bamboo
    kakehi water spout, and criss-cross dark hemp twine lashing (shuro-nawa)."""
    bm_stone = bmesh.new()
    bm_bamboo = bmesh.new()
    bm_rope = bmesh.new()

    # --- A. Hand-Carved Natural River-Boulder Tsukubai Water Basin (Granite Wet) ---
    basin_c = Vector((0.0, -0.06, 0.0))
    # Authentic Kyoto hand-chiseled boulder: broader grounded rock silhouette with angular natural facets,
    # crisp chiseled flat top rim shoulder, and deeply carved smooth circular water well!
    bowl_r = 0.158
    bowl_floor_z = 0.245
    rim_z = 0.425
    outer_r = 0.305

    basin_prof = [
        (0.002, bowl_floor_z),
        (0.072, bowl_floor_z + 0.004),
        (0.130, bowl_floor_z + 0.022),
        (0.152, bowl_floor_z + 0.085),
        (bowl_r, rim_z - 0.024),
        (bowl_r + 0.010, rim_z + 0.000),   # crisp hand-chiseled inner rim edge
        (bowl_r + 0.062, rim_z + 0.004),   # flat chiseled granite top rim collar
        (outer_r * 0.88, rim_z - 0.028),
        (outer_r * 1.00, 0.320),
        (outer_r * 1.05, 0.210),
        (outer_r * 1.02, 0.105),
        (outer_r * 0.94, 0.032),
        (outer_r * 0.84, 0.00),
    ]
    n_seg = 36
    seed_b = Vector((4.2, -1.9, 2.8))

    def boulder_mod(rad, z, ang, idx):
        # Interior carved well (idx 0..5) stays cleanly circular; exterior boulder gets craggy natural rock planes!
        if idx <= 5:
            return rad * (1.0 + 0.015 * math.sin(ang * 3.0 + 0.5))
        p_probe = Vector((rad * math.cos(ang), rad * math.sin(ang), z)) * 3.8 + seed_b
        n1 = noise.noise(p_probe)
        n2 = noise.noise(p_probe * 2.7 - seed_b)
        # Angular faceted river-rock ridges (abs(sin) creates realistic cleaved granite planes!)
        cleave = -0.095 * abs(math.sin(ang * 2.5 + 0.4)) + 0.085 * math.cos(ang * 3.0 - 0.7)
        rock_w = 0.45 if idx == 6 else 1.0
        return rad * (1.0 + rock_w * (cleave + 0.16 * n1 + 0.065 * n2))

    rings = []
    for idx, (rad, z) in enumerate(basin_prof):
        ring = []
        for s in range(n_seg):
            ang = 2.0 * math.pi * s / n_seg
            r_eff = boulder_mod(rad, z, ang, idx)
            z_eff = z
            if idx in (5, 6, 7):
                front_align = max(0.0, -math.sin(ang)) ** 6.0
                z_eff -= 0.024 * front_align  # carved wet water overflow channel!
                z_eff += (0.006 if idx == 5 else 0.015) * noise.noise(Vector((math.cos(ang) * 2.6, math.sin(ang) * 2.6, 1.7)))
            elif idx in (8, 9, 10):
                z_eff += 0.022 * noise.noise(Vector((math.cos(ang) * 2.5, math.sin(ang) * 2.5, z * 4.5)))
            ring.append(basin_c + Vector((r_eff * math.cos(ang), r_eff * math.sin(ang), max(0.0, z_eff))))
        rings.append(ring)
    loft_rings(bm_stone, rings, closed_u=True, cap_start=False, cap_end=True, uv_v_scale=1.5)

    # Natural flat-topped Kyoto garden companion stepping stones (mae-ishi / yuoke-ishi) nestled beside the basin!
    for sc, s_rad, s_seed in [
        (Vector((-0.36, -0.20, 0.068)), (0.16, 0.125, 0.072), Vector((11.1, 3.3, 1.9))),
        (Vector((0.35, -0.15, 0.062)), (0.145, 0.115, 0.065), Vector((-6.2, 8.1, 4.4))),
    ]:
        res = bmesh.ops.create_icosphere(bm_stone, subdivisions=2, radius=1.0)
        for v in res["verts"]:
            p = v.co.copy()
            # Flatten top naturally like traditional flat-faced Kyoto stepping stones
            if p.z > 0.55:
                p.z = 0.55 + (p.z - 0.55) * 0.28
            nv = noise.noise(p * 2.1 + s_seed) * 0.22 + noise.noise(p * 4.5 - s_seed) * 0.08
            p.x *= s_rad[0] * (1.0 + nv)
            p.y *= s_rad[1] * (1.0 + nv)
            p.z *= s_rad[2] * (1.0 + nv * 0.6)
            v.co = sc + p
            if v.co.z < 0.0:
                v.co.z = 0.0

    # --- B. Bamboo Helper with Authentic Raised Nodal Rings (Fushi) ---
    def add_bamboo_culm(p0, p1, r_outer, r_inner, n_nodes=3, bevel_tip_end=False, n_seg=18):
        axis = p1 - p0
        length = axis.length
        dir_v = axis.normalized()
        rot_q = Vector((0, 0, 1)).rotation_difference(dir_v)

        # Build axial station list with tight double-ridge profiles at every bamboo node!
        z_stations = [(0.0, 1.0)]
        for k in range(1, n_nodes + 1):
            zn = length * (k / float(n_nodes + 1))
            z_stations.extend([
                (zn - 0.018, 1.0),
                (zn - 0.006, 1.095),  # lower nodal sheath ridge
                (zn, 1.035),          # nodal groove
                (zn + 0.006, 1.085),  # upper nodal ridge
                (zn + 0.018, 1.0),
            ])
        z_stations.append((length, 1.0))

        # Outer wall rings
        out_rings = []
        for z, r_mul in z_stations:
            ring = []
            for s in range(n_seg):
                a = 2 * math.pi * s / n_seg
                z_eff = z
                # Authentic oblique 42-degree diagonal cut at pouring spout tip!
                if bevel_tip_end and abs(z - length) < 1e-5:
                    z_eff = z - r_outer * 1.25 * math.sin(a)
                p_loc = Vector((r_outer * r_mul * math.cos(a), r_outer * r_mul * math.sin(a), z_eff))
                ring.append(p0 + rot_q @ p_loc)
            out_rings.append(ring)
        loft_rings(bm_bamboo, out_rings, closed_u=True, cap_start=True, cap_end=False)

        # Hollow inner bore near top/pouring end for realism!
        in_z = [length * 0.55, length]
        in_rings = []
        for z in in_z:
            ring = []
            for s in range(n_seg):
                a = 2 * math.pi * s / n_seg
                z_eff = z
                if bevel_tip_end and abs(z - length) < 1e-5:
                    z_eff = z - r_inner * 1.25 * math.sin(a)
                p_loc = Vector((r_inner * math.cos(a), r_inner * math.sin(a), z_eff))
                ring.append(p0 + rot_q @ p_loc)
            in_rings.append(ring)
        # Connect top bevel rim between outer and inner ring + inner bore wall
        top_out = out_rings[-1]
        top_in = in_rings[-1]
        bot_in = in_rings[0]
        v_to = [bm_bamboo.verts.new(p) for p in top_out]
        v_ti = [bm_bamboo.verts.new(p) for p in top_in]
        v_bi = [bm_bamboo.verts.new(p) for p in bot_in]
        for s in range(n_seg):
            sn = (s + 1) % n_seg
            bm_bamboo.faces.new((v_to[s], v_to[sn], v_ti[sn], v_ti[s]))
            bm_bamboo.faces.new((v_ti[s], v_ti[sn], v_bi[sn], v_bi[s]))

    # Upright bamboo standpipe behind basin (Y = +0.26, Z = 0..0.92m)
    post_x, post_y = 0.0, 0.27
    add_bamboo_culm(Vector((post_x, post_y, 0.0)), Vector((post_x, post_y, 0.92)), r_outer=0.036, r_inner=0.026, n_nodes=4, bevel_tip_end=False)

    # Angled overhanging bamboo Kakehi water spout pouring into basin center!
    spout_p0 = Vector((post_x, post_y + 0.055, 0.725))
    spout_p1 = Vector((post_x, -0.025, 0.575))
    add_bamboo_culm(spout_p0, spout_p1, r_outer=0.024, r_inner=0.017, n_nodes=2, bevel_tip_end=True)

    # --- C. Dark Hemp Twine Lashing (Shuro-nawa) at Bamboo T-Junction ---
    junc = Vector((post_x, post_y, 0.695))
    spout_dir = (spout_p1 - spout_p0).normalized()

    def add_rope_loop(center, normal_axis, rx, ry, cord_r=0.0052, n_pts=26, n_seg=7, phase=0.0):
        rot_q = Vector((0, 0, 1)).rotation_difference(normal_axis.normalized())
        pts = []
        for i in range(n_pts + 1):
            a = 2 * math.pi * i / n_pts + phase
            # Slight braided twist undulation along cord
            w = 1.0 + 0.03 * math.sin(a * 6.0)
            p_loc = Vector((rx * w * math.cos(a), ry * w * math.sin(a), 0.0))
            pts.append(center + rot_q @ p_loc)
        frames = compute_bishop_frames(pts)
        rings = []
        for i in range(n_pts + 1):
            _, b_v, u_v = frames[i]
            ring = [pts[i] + b_v * (cord_r * math.cos(2 * math.pi * s / n_seg)) + u_v * (cord_r * math.sin(2 * math.pi * s / n_seg)) for s in range(n_seg)]
            rings.append(ring)
        loft_rings(bm_rope, rings, closed_u=True, cap_start=False, cap_end=False)

    # 5 Diagonal X-lashing figure wraps binding spout tightly to post
    for sign in (-1, 1):
        for off in (-0.014, -0.005, 0.005, 0.014):
            ax = Vector((sign * 0.72, 0.25, 0.65)).normalized()
            add_rope_loop(junc + Vector((0, -0.006, off * 0.5)), ax, rx=0.044, ry=0.049, cord_r=0.0050)
    # 3 Horizontal collar frapping turns gripping the post directly below & above junction
    for z_f in (0.648, 0.658, 0.738):
        add_rope_loop(Vector((post_x, post_y, z_f)), Vector((0, 0, 1)), rx=0.041, ry=0.041, cord_r=0.0052)
    # Hanging knotted hemp cord ends draped down the front of the post
    for side_k in (-1, 1):
        tail_pts = [
            Vector((post_x + side_k * 0.012, post_y - 0.040, 0.652)),
            Vector((post_x + side_k * 0.022, post_y - 0.046, 0.585)),
            Vector((post_x + side_k * 0.028, post_y - 0.042, 0.520)),
        ]
        frames = compute_bishop_frames(tail_pts)
        t_rings = [
            [tail_pts[i] + frames[i][1] * (0.0046 * math.cos(2 * math.pi * s / 6)) + frames[i][2] * (0.0046 * math.sin(2 * math.pi * s / 6)) for s in range(6)]
            for i in range(len(tail_pts))
        ]
        loft_rings(bm_rope, t_rings, closed_u=True, cap_start=True, cap_end=True)

    # --- D. Bamboo Ladle Rest (Watashi) & Resting Bamboo Dipper (Hishaku) ---
    # Two parallel slender bamboo rest rods laid across the stone basin rim
    for dy_w in (-0.042, 0.042):
        add_bamboo_culm(
            Vector((-0.245, -0.06 + dy_w, rim_z + 0.014)),
            Vector((0.245, -0.06 + dy_w, rim_z + 0.014)),
            r_outer=0.0105, r_inner=0.0065, n_nodes=2, bevel_tip_end=False, n_seg=12,
        )

    # Resting Bamboo Ladle (Hishaku): hollow thin-walled bamboo cup + slender tapered handle!
    cup_c = Vector((-0.075, -0.082, rim_z + 0.024))
    cup_prof = [
        (0.033, 0.00),
        (0.035, 0.008),
        (0.036, 0.064),
        (0.034, 0.066),
        (0.030, 0.064),
        (0.029, 0.010),
        (0.002, 0.008),
    ]
    add_lathe_to_bm(bm_bamboo, cup_prof, n_seg=20, center=cup_c, cap_bot=True, cap_top=False)
    # Slender tapered bamboo dipper handle piercing through cup wall & resting across the right watashi rod
    h_p0 = cup_c + Vector((-0.042, 0.008, 0.044))
    h_p1 = Vector((0.285, -0.035, rim_z + 0.035))
    add_bamboo_culm(h_p0, h_p1, r_outer=0.0068, r_inner=0.003, n_nodes=2, bevel_tip_end=False, n_seg=10)

    obj_stone = bmesh_to_obj("Tsukubai_Boulder_Basin", bm_stone, "granite_wet", smooth_angle_deg=None)
    obj_bamboo = bmesh_to_obj("Tsukubai_Kakehi_Bamboo", bm_bamboo, "bamboo_aged", smooth_angle_deg=42.0)
    add_weighted_normal(obj_bamboo)
    obj_rope = bmesh_to_obj("Tsukubai_ShuroNawa_Rope", bm_rope, "hemp_rope", smooth_angle_deg=None)
    return [obj_stone, obj_bamboo, obj_rope]


# ===========================================================================
# 5D. CHOCHIN HANGING PAPER LANTERN (~2.8K–4.2K tris)
# ===========================================================================
def build_chochin_lantern():
    """Hanging ribbed Japanese paper chochin lantern with 15 scalloped bamboo
    spiral ribs, turned urushi-black wooden rims, forged iron bail & S-hook,
    and sculpted silk tassel."""
    bm_paper = bmesh.new()
    bm_lacquer = bmesh.new()

    # Vertical layout (total H = 0.68m, base of tassel cleanly at Z=0.0)
    z_bot_rim = 0.165
    z_top_rim = 0.540
    body_h = z_top_rim - z_bot_rim
    r_mid = 0.162
    r_end = 0.092

    # 1. Ribbed Translucent Oval Washi Paper Body (14 plump bamboo-rib undulations!)
    n_ribs = 14
    sub_per_rib = 3
    total_rings = n_ribs * sub_per_rib + 1
    paper_prof = []
    for i in range(total_rings):
        t = i / float(total_rings - 1)
        z = z_bot_rim + t * body_h
        # Plump classical Kyoto barrel/oval lantern silhouette
        env = math.sin(t * math.pi) ** 0.62
        r_base = r_end + (r_mid - r_end) * env
        # Crisp puffed accordion scalloping between bamboo hoops!
        rib_phase = (i % sub_per_rib) / float(sub_per_rib)
        puff = 0.0090 * math.sin(rib_phase * math.pi)
        paper_prof.append((r_base + puff, z))

    add_lathe_to_bm(bm_paper, paper_prof, n_seg=26, cap_bot=False, cap_top=False, uv_u_scale=2.0, uv_v_scale=2.0)

    # Crisp dark bamboo spiral rib cords tucked cleanly in the 13 accordion valleys
    for rib_i in range(1, n_ribs):
        t = rib_i / float(n_ribs)
        z = z_bot_rim + t * body_h
        env = math.sin(t * math.pi) ** 0.62
        r_rib = r_end + (r_mid - r_end) * env + 0.0020
        pts = [
            Vector((r_rib * math.cos(2 * math.pi * s / 22), r_rib * math.sin(2 * math.pi * s / 22), z + (s / 22.0) * (body_h / n_ribs) * 0.20))
            for s in range(23)
        ]
        frames = compute_bishop_frames(pts)
        r_rings = [
            [pts[k] + frames[k][1] * (0.0028 * math.cos(2 * math.pi * m / 4)) + frames[k][2] * (0.0028 * math.sin(2 * math.pi * m / 4)) for m in range(4)]
            for k in range(len(pts))
        ]
        loft_rings(bm_lacquer, r_rings, closed_u=True, cap_start=False, cap_end=False)

    # 2. Turned Urushi-Black Lacquered Wooden Top & Bottom Collar Rims
    # Top rim (z = 0.528..0.568)
    top_rim_prof = [
        (r_end * 0.78, z_top_rim - 0.010),
        (r_end + 0.010, z_top_rim - 0.008),
        (r_end + 0.015, z_top_rim + 0.008),
        (r_end + 0.010, z_top_rim + 0.026),
        (r_end - 0.002, z_top_rim + 0.032),
        (r_end * 0.74, z_top_rim + 0.028),
        (r_end * 0.74, z_top_rim - 0.008),
    ]
    add_lathe_to_bm(bm_lacquer, top_rim_prof, n_seg=30, cap_bot=False, cap_top=False)

    # Bottom rim (z = 0.138..0.176) + inner cross-bar & candle holder dish
    bot_rim_prof = [
        (r_end * 0.74, z_bot_rim + 0.008),
        (r_end + 0.010, z_bot_rim + 0.008),
        (r_end + 0.015, z_bot_rim - 0.008),
        (r_end + 0.010, z_bot_rim - 0.024),
        (r_end - 0.004, z_bot_rim - 0.030),
        (r_end * 0.74, z_bot_rim - 0.026),
        (r_end * 0.74, z_bot_rim + 0.008),
    ]
    add_lathe_to_bm(bm_lacquer, bot_rim_prof, n_seg=30, cap_bot=False, cap_top=False)

    # Bottom iron cross-bar & inner candle saucer
    add_beveled_box_bm(bm_lacquer, Vector((0, 0, z_bot_rim - 0.012)), (r_end * 1.60, 0.010, 0.008), bevel_w=0.0015, bevel_segs=1)
    add_lathe_to_bm(bm_lacquer, [(0.036, z_bot_rim - 0.006), (0.042, z_bot_rim + 0.012), (0.010, z_bot_rim + 0.010)], n_seg=14, cap_bot=True, cap_top=True)

    # 3. Forged Iron Hanging Bail Arch + S-Hook (z = 0.562..0.680)
    # Arched wire bail anchored into twin top rim eyelets
    bail_pts = []
    for i in range(15):
        th = math.pi * i / 14.0  # 0 (right) -> pi (left)
        bx = (r_end - 0.004) * math.cos(th)
        bz = z_top_rim + 0.028 + 0.068 * math.sin(th)
        bail_pts.append(Vector((bx, 0.0, bz)))
    frames = compute_bishop_frames(bail_pts)
    b_rings = [
        [bail_pts[k] + frames[k][1] * (0.0038 * math.cos(2 * math.pi * m / 8)) + frames[k][2] * (0.0038 * math.sin(2 * math.pi * m / 8)) for m in range(8)]
        for k in range(len(bail_pts))
    ]
    loft_rings(bm_lacquer, b_rings, closed_u=True, cap_start=True, cap_end=True)

    # Forged top hanging S-hook
    hook_pts = []
    for i in range(16):
        th = -math.pi * 0.65 + (math.pi * 1.85) * (i / 15.0)
        hx = 0.018 * math.cos(th)
        hz = z_top_rim + 0.118 + 0.022 * math.sin(th)
        hook_pts.append(Vector((hx, 0.0, hz)))
    frames = compute_bishop_frames(hook_pts)
    h_rings = [
        [hook_pts[k] + frames[k][1] * (0.0034 * math.cos(2 * math.pi * m / 8)) + frames[k][2] * (0.0034 * math.sin(2 * math.pi * m / 8)) for m in range(8)]
        for k in range(len(hook_pts))
    ]
    loft_rings(bm_lacquer, h_rings, closed_u=True, cap_start=True, cap_end=True)

    # 4. Sculpted Silk Tassel (Fusa) hanging gracefully down to Z=0.00
    tassel_prof = [
        (0.020, 0.000),  # flared bottom silk fringe tips at Z=0
        (0.017, 0.028),
        (0.013, 0.062),
        (0.010, 0.088),
        (0.015, 0.098),  # turned decorative lacquered tassel cap bead
        (0.016, 0.110),
        (0.008, 0.118),
        (0.0045, 0.125),  # suspension cord up to bottom crossbar
        (0.0045, z_bot_rim - 0.012),
    ]
    add_lathe_to_bm(
        bm_lacquer, tassel_prof, n_seg=18, cap_bot=True, cap_top=True,
        radius_mod_fn=lambda rad, z, ang, idx: rad * (1.0 + 0.09 * math.sin(ang * 9.0)) if idx <= 3 else rad,
    )

    obj_paper = bmesh_to_obj("Chochin_Washi_Paper", bm_paper, "washi_paper", smooth_angle_deg=None)
    obj_lacq = bmesh_to_obj("Chochin_Lacquer_Hardware", bm_lacquer, "lacquer_black", smooth_angle_deg=42.0)
    add_weighted_normal(obj_lacq)
    return [obj_paper, obj_lacq]


# ===========================================================================
# 5E. NISHIKIGOI KOI FISH (~3.2K–4.8K tris)
# ===========================================================================
def build_koi_fish():
    """Smooth Sub-D sculpted swimming Nishikigoi koi with graceful S-curve body,
    sculpted carp mouth, barbels, domed eyes, gill creases, and flowing flared
    pectoral, dorsal, pelvic, anal & forked caudal fins."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()

    body_len = 0.48  # Nose to tail-base; caudal fin extends another ~0.14m -> ~0.62m total!
    z_center = 0.085

    def spine_x(t):
        """Graceful swimming S-curve along t in [0=nose .. 1=caudal peduncle]."""
        return 0.042 * math.sin(t * 2.0 * math.pi - 0.35) * (0.25 + 0.95 * t)

    def spine_y(t):
        # Nose faces -Y (so +Z forward in glTF!)
        return -body_len * 0.48 + t * body_len

    def spine_pt(t):
        return Vector((spine_x(t), spine_y(t), z_center + 0.008 * math.sin(t * math.pi)))

    # 1. Fusiform Plump Koi Body Lofted Along S-Curve Spine
    n_long = 22
    n_rad = 16
    t_vals = [i / float(n_long - 1) for i in range(n_long)]
    s_pts = [spine_pt(t) for t in t_vals]
    frames = compute_bishop_frames(s_pts, initial_up=Vector((0, 0, 1)))

    body_rings = []
    for i, t in enumerate(t_vals):
        # Authentic Nishikigoi fullness profile: blunt carp snout -> broad shoulders (t~0.28) -> tapered peduncle
        if t < 0.02:
            rx = 0.015 * (t / 0.02 + 0.22)
            rz_top = 0.013 * (t / 0.02 + 0.22)
            rz_bot = 0.011 * (t / 0.02 + 0.22)
        else:
            # Smooth carp torpedo curve
            env = math.sin(min(1.0, (t ** 0.72)) * math.pi)
            rx = 0.008 + 0.058 * (env ** 0.92)
            rz_top = 0.010 + 0.058 * (math.sin(min(1.0, (t ** 0.76)) * math.pi) ** 0.88)
            rz_bot = 0.009 + 0.042 * (env ** 1.05)
            # Subtle gill-plate (operculum) indentation near t = 0.22
            if 0.19 < t < 0.25:
                gill = math.sin(((t - 0.19) / 0.06) * math.pi)
                rx *= (1.0 - 0.045 * gill)

        _, b_v, u_v = frames[i]
        # Keep dorsal up aligned smoothly with +Z
        u_v = Vector((0, 0, 1))
        t_v = frames[i][0]
        b_v = t_v.cross(u_v).normalized()
        u_v = b_v.cross(t_v).normalized()

        ring = []
        for s in range(n_rad):
            a = 2.0 * math.pi * s / n_rad  # 0 = side, pi/2 = dorsal top, -pi/2 = belly
            ca, sa = math.cos(a), math.sin(a)
            rz = rz_top if sa >= 0 else rz_bot
            # Slightly flatter broad koi back & subtle dorsal ridge
            w_mod = 1.0 - 0.12 * (sa ** 4)
            p = s_pts[i] + b_v * (rx * w_mod * ca) + u_v * (rz * sa)
            ring.append(p)
        body_rings.append(ring)

    # Loft body with clean dorsal-planar-friendly UVs (U=side wrap, V=nose-to-tail)
    loft_rings(bm, body_rings, closed_u=True, cap_start=True, cap_end=True, uv_v_coords=t_vals, uv_u_scale=1.0, uv_v_scale=1.0)

    # 2. Domed Koi Eyes & Delicate Curved Whisker Barbels (Hige)
    eye_p = spine_pt(0.085)
    t_head = (spine_pt(0.11) - spine_pt(0.06)).normalized()
    right_head = t_head.cross(Vector((0, 0, 1))).normalized()
    # Sculpted rounded carp mouth lip rim at snout tip
    snout_c = spine_pt(0.005) + Vector((0, 0, -0.005))
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.012, matrix=Matrix.Translation(snout_c) @ Matrix.Diagonal((1.25, 0.75, 0.80, 1.0)))
    for side in (-1, 1):
        # Slightly raised glossy eyeball socket
        e_pos = eye_p + right_head * (side * 0.036) + Vector((0, 0, 0.014))
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.0095, matrix=Matrix.Translation(e_pos))

        # Primary long curved koi barbel + secondary smaller barbel near mouth corners
        b_base = spine_pt(0.025) + right_head * (side * 0.019) + Vector((0, 0, -0.008))
        b_pts = [
            b_base,
            b_base + right_head * (side * 0.018) + t_head * 0.010 + Vector((0, 0, -0.008)),
            b_base + right_head * (side * 0.032) + t_head * 0.028 + Vector((0, 0, -0.015)),
            b_base + right_head * (side * 0.036) + t_head * 0.044 + Vector((0, 0, -0.018)),
        ]
        bf = compute_bishop_frames(b_pts)
        brings = []
        for bi, bp in enumerate(b_pts):
            rr = 0.0036 * (1.0 - 0.75 * (bi / 3.0))
            brings.append([bp + bf[bi][1] * (rr * math.cos(2 * math.pi * k / 6)) + bf[bi][2] * (rr * math.sin(2 * math.pi * k / 6)) for k in range(6)])
        loft_rings(bm, brings, closed_u=True, cap_start=True, cap_end=True)

    # 3. Flowing Thin Solidified Sculpted Fins Helper
    def add_sculpted_fin(grid_pts, thickness=0.0038):
        """Convert a 2D (nu x nv) curved fin sheet into a thin, gracefully tapered
        double-sided airfoil fin mesh with clean UVs."""
        nu = len(grid_pts)
        nv = len(grid_pts[0])
        top_v = [[None] * nv for _ in range(nu)]
        bot_v = [[None] * nv for _ in range(nu)]

        for i in range(nu):
            for j in range(nv):
                p = grid_pts[i][j]
                # Estimate surface normal from neighbors
                p_u = grid_pts[min(nu - 1, i + 1)][j] - grid_pts[max(0, i - 1)][j]
                p_v = grid_pts[i][min(nv - 1, j + 1)] - grid_pts[i][max(0, j - 1)]
                nrm = p_u.cross(p_v)
                if nrm.length < 1e-6:
                    nrm = Vector((0, 0, 1))
                else:
                    nrm.normalize()
                # Taper thickness smoothly from fin root (j=0) to razor-thin ruffled tip (j=nv-1)
                t_eff = thickness * (1.0 - 0.80 * (j / float(nv - 1)))
                top_v[i][j] = bm.verts.new(p + nrm * (t_eff * 0.5))
                bot_v[i][j] = bm.verts.new(p - nrm * (t_eff * 0.5))

        for i in range(nu - 1):
            for j in range(nv - 1):
                u0, u1 = i / float(nu - 1), (i + 1) / float(nu - 1)
                v0, v1 = j / float(nv - 1), (j + 1) / float(nv - 1)
                f1 = bm.faces.new((top_v[i][j], top_v[i + 1][j], top_v[i + 1][j + 1], top_v[i][j + 1]))
                f2 = bm.faces.new((bot_v[i][j], bot_v[i][j + 1], bot_v[i + 1][j + 1], bot_v[i + 1][j]))
                for f in (f1, f2):
                    for lp in f.loops:
                        lp[uv_layer].uv = (u0 * 0.5 + 0.25, v0 * 0.5 + 0.25)

        # Stitch outer fin margin neatly
        for i in range(nu - 1):
            bm.faces.new((top_v[i][nv - 1], top_v[i + 1][nv - 1], bot_v[i + 1][nv - 1], bot_v[i][nv - 1]))
        for j in range(nv - 1):
            bm.faces.new((top_v[0][j + 1], top_v[0][j], bot_v[0][j], bot_v[0][j + 1]))
            bm.faces.new((top_v[nu - 1][j], top_v[nu - 1][j + 1], bot_v[nu - 1][j + 1], bot_v[nu - 1][j]))

    # A. Broad Flowing Fan-Like Pectoral Fins (iconic Nishikigoi silhouette!)
    for side in (-1, 1):
        pec_grid = []
        nu, nv = 6, 4
        root_t = 0.24
        for i in range(nu):
            u = i / float(nu - 1)  # 0 = leading edge -> 1 = trailing edge
            t_r = root_t + u * 0.14
            rp = spine_pt(t_r)
            tv = (spine_pt(min(1.0, t_r + 0.02)) - rp).normalized()
            rv = tv.cross(Vector((0, 0, 1))).normalized()
            row = []
            # Rounded broad fan profile
            span = 0.105 * (0.45 + 0.55 * math.sin((0.18 + 0.78 * u) * math.pi))
            for j in range(nv):
                v = j / float(nv - 1)
                sweep_back = (0.048 * u + 0.068 * (v ** 1.3))
                out_dist = 0.044 + span * v
                droop = -0.028 - 0.026 * (v ** 1.2) + 0.006 * math.sin(u * 4.5 * math.pi) * v
                p = rp + rv * (side * out_dist) + tv * sweep_back + Vector((0, 0, droop))
                row.append(p)
            pec_grid.append(row)
        add_sculpted_fin(pec_grid, thickness=0.0042)

    # B. Paired Pelvic Fins (lower belly stabilizers)
    for side in (-1, 1):
        pel_grid = []
        for i in range(5):
            u = i / 4.0
            t_r = 0.48 + u * 0.10
            rp = spine_pt(t_r)
            tv = (spine_pt(min(1.0, t_r + 0.02)) - rp).normalized()
            rv = tv.cross(Vector((0, 0, 1))).normalized()
            row = []
            span = 0.056 * (0.4 + 0.6 * math.sin((0.2 + 0.75 * u) * math.pi))
            for j in range(4):
                v = j / 3.0
                p = rp + rv * (side * (0.020 + span * v * 0.82)) + tv * (0.048 * v) + Vector((0, 0, -0.036 - 0.038 * v))
                row.append(p)
            pel_grid.append(row)
        add_sculpted_fin(pel_grid, thickness=0.0036)

    # C. Tall Flowing Dorsal Fin undulating gracefully along S-curved back
    dor_grid = []
    nu_d, nv_d = 8, 3
    for i in range(nu_d):
        u = i / float(nu_d - 1)
        t_r = 0.36 + u * 0.34
        rp = spine_pt(t_r)
        tv = (spine_pt(min(1.0, t_r + 0.02)) - rp).normalized()
        rv = tv.cross(Vector((0, 0, 1))).normalized()
        # Dorsal fin height profile: tall sweeping leading crest sloping smoothly back
        fh = 0.068 * (0.35 + 0.65 * math.sin((0.12 + 0.85 * u) * math.pi)) * (1.12 - 0.30 * u)
        # Base height on top of back
        env_top = 0.010 + 0.054 * (math.sin(min(1.0, (t_r ** 0.76)) * math.pi) ** 0.88)
        row = []
        for j in range(nv_d):
            v = j / float(nv_d - 1)
            wave_x = 0.014 * math.sin(u * math.pi * 1.4 - 0.5) * (v ** 1.3)
            p = rp + Vector((0, 0, env_top - 0.006 + fh * v)) + tv * (0.032 * v) + rv * wave_x
            row.append(p)
        dor_grid.append(row)
    add_sculpted_fin(dor_grid, thickness=0.0040)

    # D. Small Flowing Anal Fin
    anal_grid = []
    for i in range(5):
        u = i / 4.0
        t_r = 0.74 + u * 0.11
        rp = spine_pt(t_r)
        tv = (spine_pt(min(1.0, t_r + 0.02)) - rp).normalized()
        row = []
        fh = 0.042 * math.sin((0.15 + 0.80 * u) * math.pi)
        for j in range(4):
            v = j / 3.0
            p = rp + Vector((0, 0, -0.020 - fh * v)) + tv * (0.035 * v)
            row.append(p)
        anal_grid.append(row)
    add_sculpted_fin(anal_grid, thickness=0.0034)

    # E. Large Deeply-Forked Flowing Caudal (Tail) Fin sweeping dynamically with the S-curve!
    tail_base = spine_pt(0.985)
    t_tail = (spine_pt(1.0) - spine_pt(0.92)).normalized()
    r_tail = t_tail.cross(Vector((0, 0, 1))).normalized()
    caud_grid = []
    nu_c, nv_c = 9, 4
    for i in range(nu_c):
        u = -1.0 + 2.0 * i / float(nu_c - 1)  # -1 = lower lobe tip -> 0 = center fork -> +1 = upper lobe tip
        # Deep graceful fork notch at center (u=0), long sweeping lobes at |u| ~ 0.82
        lobe_len = 0.145 * (0.48 + 0.62 * (abs(u) ** 1.25)) * (1.0 - 0.18 * (u ** 4))
        row = []
        for j in range(nv_c):
            v = j / float(nv_c - 1)
            z_spread = u * (0.016 + 0.088 * (v ** 0.85))
            # Flowing tail whip curve following the S-motion!
            whip_x = -0.048 * (v ** 1.65) + 0.010 * math.sin(u * 2.5 * math.pi) * (v ** 1.5)
            p = tail_base + t_tail * (lobe_len * v) + r_tail * whip_x + Vector((0, 0, z_spread))
            row.append(p)
        caud_grid.append(row)
    add_sculpted_fin(caud_grid, thickness=0.0040)

    obj = bmesh_to_obj("Nishikigoi_Koi", bm, "koi_scales", smooth_angle_deg=None)
    # Apply 1 level of Catmull-Clark Subsurf for silky organic marine curvature!
    add_subsurf(obj, levels=1)
    return [obj]


# ===========================================================================
# 6. SHOJI SCREEN PAIR (Intact + Weathered/Torn Skewed Twin, ~4K–6K tris)
# ===========================================================================
def build_shoji_screen_pair():
    """Authentic Japanese sliding kumiko lattice shoji door pair:
    Left intact sliding screen + Right subtly skewed weathered screen with
    authentic jagged torn paper openings and 3D curled paper flaps."""
    bm_wood = bmesh.new()
    bm_paper = bmesh.new()
    uv_p = bm_paper.loops.layers.uv.verify()

    panel_w = 0.98
    panel_h = 2.12
    sill_h = 0.034

    # 1. Beveled Cedar Sliding Threshold Track Sill (Shikii) at Z=0..0.034
    # Outer lip, center divider rib, inner lip forming twin offset sliding channels
    add_beveled_box_bm(bm_wood, Vector((0.0, 0.0, 0.010)), (2.06, 0.118, 0.020), bevel_w=0.003, bevel_segs=1)
    for ry in (-0.050, 0.0, 0.050):
        add_beveled_box_bm(bm_wood, Vector((0.0, ry, 0.025)), (2.06, 0.016, 0.016), bevel_w=0.0025, bevel_segs=1)

    def build_panel(center_x, track_y, base_z, skew_roll_deg=0.0, skew_yaw_deg=0.0, torn_cells=None, broken_bars=None, hikite_side=1):
        """Build a full kumiko lattice shoji door panel with koshi-ita kick panel,
        beveled stiles, recessed wooden hikite finger pull, and intact or torn paper."""
        torn_cells = torn_cells or {}
        broken_bars = broken_bars or set()

        # Pivot at lower bottom-left corner when skewed so corner rests naturally on the sill!
        pivot = Vector((center_x - panel_w * 0.5, track_y, base_z))
        m_panel = (
            Matrix.Translation(pivot)
            @ Euler((0.0, math.radians(skew_roll_deg), math.radians(skew_yaw_deg)), "XYZ").to_matrix().to_4x4()
            @ Matrix.Translation(Vector((panel_w * 0.5, 0.0, 0.0)))
        )

        def add_local_box(pos_l, size_l, rot_l=(0, 0, 0), bev=0.0035, segs=1):
            m = m_panel @ Matrix.Translation(pos_l) @ Euler(rot_l, "XYZ").to_matrix().to_4x4() @ Matrix.Diagonal((*size_l, 1.0))
            res = bmesh.ops.create_cube(bm_wood, size=1.0, matrix=m)
            edges = list({e for v in res["verts"] for e in v.link_edges})
            if bev > 0:
                bmesh.ops.bevel(bm_wood, geom=edges, offset=bev, segments=segs, affect="EDGES", clamp_overlap=True)

        stile_w = 0.048
        frame_d = 0.032
        bot_rail_h = 0.072
        top_rail_h = 0.058
        koshi_top_z = 0.46
        waist_h = 0.042

        # Outer vertical stiles (kamachi)
        for sx in (-1, 1):
            add_local_box(Vector((sx * (panel_w * 0.5 - stile_w * 0.5), 0.0, panel_h * 0.5)), (stile_w, frame_d, panel_h), bev=0.004, segs=2)

        # Bottom rail, top rail, and molded waist rail (naka-zan)
        inner_w = panel_w - stile_w * 2.0
        add_local_box(Vector((0.0, 0.0, bot_rail_h * 0.5)), (inner_w + 0.004, frame_d, bot_rail_h), bev=0.0038, segs=2)
        add_local_box(Vector((0.0, 0.0, panel_h - top_rail_h * 0.5)), (inner_w + 0.004, frame_d, top_rail_h), bev=0.0038, segs=2)
        add_local_box(Vector((0.0, 0.0, koshi_top_z)), (inner_w + 0.004, frame_d * 0.96, waist_h), bev=0.0038, segs=2)

        # Lower Solid Cedar Kick Panel (Koshi-ita): 4 subtly beveled horizontal wainscot boards
        koshi_bot = bot_rail_h
        koshi_h = (koshi_top_z - waist_h * 0.5) - koshi_bot
        for kb in range(4):
            bh = koshi_h / 4.0
            bz = koshi_bot + (kb + 0.5) * bh
            add_local_box(Vector((0.0, 0.0, bz)), (inner_w + 0.002, 0.015, bh - 0.0025), bev=0.0028, segs=2)

        # Recessed Beveled Wooden Finger Pull (Hikite) inset into inner stile at hand height!
        hx = hikite_side * (panel_w * 0.5 - stile_w * 0.5)
        hz = 0.94
        # Sculpted oval beveled pull escutcheon molding on front & back
        for fy in (-1, 1):
            for ox, oz, sx_h, sz_h in [
                (0.0, 0.044, 0.036, 0.010),
                (0.0, -0.044, 0.036, 0.010),
                (-0.014, 0.0, 0.009, 0.088),
                (0.014, 0.0, 0.009, 0.088),
            ]:
                add_local_box(Vector((hx + ox, fy * (frame_d * 0.5 + 0.002), hz + oz)), (sx_h, 0.008, sz_h), bev=0.0020, segs=2)

        # Intricate Narrow Kumiko Lattice Muntins (5 columns x 7 rows) + Traditional Kyoto Transom Lattice (Yukimi-shoji top row)!
        n_cols = 5
        n_rows = 7
        grid_z0 = koshi_top_z + waist_h * 0.5
        grid_z1 = panel_h - top_rail_h
        grid_h = grid_z1 - grid_z0
        cell_w = inner_w / float(n_cols)
        cell_h = grid_h / float(n_rows)
        bar_w = 0.0115
        bar_d = 0.016

        # Traditional subtle Kyoto fine sub-muntin vertical accent bars in top transom row (row = n_rows - 1)
        top_row_z = grid_z1 - cell_h * 0.5
        for c in range(n_cols):
            cx_cell = -inner_w * 0.5 + (c + 0.5) * cell_w
            for sub_x in (-0.25, 0.25):
                add_local_box(Vector((cx_cell + sub_x * cell_w, -0.004, top_row_z)), (bar_w * 0.72, bar_d * 0.85, cell_h), bev=0.0016, segs=2)

        # Vertical kumiko bars (4 interior columns, crisp bevel_segs=2 chamfers!)
        for c in range(1, n_cols):
            bx = -inner_w * 0.5 + c * cell_w
            if ("v", c) in broken_bars:
                # Weathered snapped muntin with gap & angled dangling splinter!
                add_local_box(Vector((bx, -0.004, grid_z0 + grid_h * 0.24)), (bar_w, bar_d, grid_h * 0.48), bev=0.0020, segs=2)
                add_local_box(Vector((bx + 0.018, -0.012, grid_z0 + grid_h * 0.56)), (bar_w, bar_d, grid_h * 0.16), rot_l=(0.12, 0.28, 0.08), bev=0.0018, segs=2)
                add_local_box(Vector((bx, -0.004, grid_z1 - grid_h * 0.14)), (bar_w, bar_d, grid_h * 0.28), bev=0.0020, segs=2)
            else:
                add_local_box(Vector((bx, -0.004, grid_z0 + grid_h * 0.5)), (bar_w, bar_d, grid_h + 0.004), bev=0.0020, segs=2)

        # Horizontal kumiko bars (6 interior rows, crisp bevel_segs=2 chamfers!)
        for r in range(1, n_rows):
            bz = grid_z0 + r * cell_h
            if ("h", r) in broken_bars:
                add_local_box(Vector((-inner_w * 0.26, -0.004, bz)), (inner_w * 0.48, bar_d, bar_w), bev=0.0020, segs=2)
                add_local_box(Vector((inner_w * 0.30, -0.009, bz - 0.014)), (inner_w * 0.38, bar_d, bar_w), rot_l=(0.0, -0.14, 0.05), bev=0.0020, segs=2)
            else:
                add_local_box(Vector((0.0, -0.004, bz)), (inner_w + 0.004, bar_d, bar_w), bev=0.0020, segs=2)

        # Translucent Stretched Washi Paper Pane (built per cell so torn holes & smoothly curled 3D flaps are genuine geometry!)
        py_sheet = 0.006
        for c in range(n_cols):
            x0 = -inner_w * 0.5 + c * cell_w
            x1 = x0 + cell_w
            for r in range(n_rows):
                z0 = grid_z0 + r * cell_h
                z1 = z0 + cell_h
                u0, u1 = c / float(n_cols), (c + 1) / float(n_cols)
                v0, v1 = r / float(n_rows), (r + 1) / float(n_rows)

                tear_mode = torn_cells.get((c, r))
                if tear_mode is None:
                    # Intact taut translucent shoji paper cell
                    v_bl = bm_paper.verts.new(m_panel @ Vector((x0, py_sheet, z0)))
                    v_br = bm_paper.verts.new(m_panel @ Vector((x1, py_sheet, z0)))
                    v_tr = bm_paper.verts.new(m_panel @ Vector((x1, py_sheet, z1)))
                    v_tl = bm_paper.verts.new(m_panel @ Vector((x0, py_sheet, z1)))
                    f = bm_paper.faces.new((v_bl, v_br, v_tr, v_tl))
                    f.loops[0][uv_p].uv = (u0, v0)
                    f.loops[1][uv_p].uv = (u1, v0)
                    f.loops[2][uv_p].uv = (u1, v1)
                    f.loops[3][uv_p].uv = (u0, v1)

                elif tear_mode == "open_curled":
                    # Smoothly curled multi-segment 3D torn washi flaps framing an organic sunlit aperture!
                    # Left curled flap (4-step smooth outward paper curl)
                    left_grid = []
                    for iu in range(4):
                        tu = iu / 3.0
                        row_v = []
                        for iv in range(4):
                            tv = iv / 3.0
                            # Jagged organic rip length along height
                            rip_w = cell_w * (0.20 + 0.14 * math.sin(tv * math.pi) + 0.04 * math.sin(tv * 7.0))
                            px = x0 + rip_w * tu
                            pz = z0 + cell_h * tv
                            # Smooth curled peel bowing toward -Y front!
                            py = py_sheet - 0.046 * (tu ** 1.8) * (0.35 + 0.65 * math.sin(tv * math.pi))
                            row_v.append(bm_paper.verts.new(m_panel @ Vector((px, py, pz))))
                        left_grid.append(row_v)
                    for iu in range(3):
                        for iv in range(3):
                            bm_paper.faces.new((left_grid[iu][iv], left_grid[iu + 1][iv], left_grid[iu + 1][iv + 1], left_grid[iu][iv + 1]))

                    # Top-right drooping curled flap
                    top_grid = []
                    for iv in range(4):
                        tv = iv / 3.0  # 0 at top rail -> 1 at torn hanging edge
                        row_v = []
                        for iu in range(4):
                            tu = iu / 3.0  # 0 mid-right -> 1 right rail
                            px = x0 + cell_w * (0.42 + 0.58 * tu)
                            drop = cell_h * (0.24 + 0.18 * (1.0 - tu))
                            pz = z1 - drop * tv
                            py = py_sheet - 0.052 * (tv ** 1.7) * (1.0 - 0.5 * tu)
                            row_v.append(bm_paper.verts.new(m_panel @ Vector((px, py, pz))))
                        top_grid.append(row_v)
                    for iv in range(3):
                        for iu in range(3):
                            bm_paper.faces.new((top_grid[iv][iu], top_grid[iv][iu + 1], top_grid[iv + 1][iu + 1], top_grid[iv + 1][iu]))

                elif tear_mode == "half_peel":
                    # Diagonal rip across cell with smoothly curled fluttering triangular-grid peel!
                    peel_grid = []
                    for iv in range(4):
                        tv = iv / 3.0
                        row_v = []
                        for iu in range(4):
                            tu = iu / 3.0
                            # Covers lower-left triangle cleanly, curling out along the diagonal rip!
                            px = x0 + cell_w * tu * (1.0 - 0.45 * tv)
                            pz = z0 + cell_h * tv * (1.0 - 0.25 * tu)
                            curl_amt = max(0.0, (tu + tv - 0.85)) ** 1.6
                            py = py_sheet - 0.068 * curl_amt
                            row_v.append(bm_paper.verts.new(m_panel @ Vector((px, py, pz))))
                        peel_grid.append(row_v)
                    for iv in range(3):
                        for iu in range(3):
                            bm_paper.faces.new((peel_grid[iv][iu], peel_grid[iv][iu + 1], peel_grid[iv + 1][iu + 1], peel_grid[iv + 1][iu]))

    # Left Door: Cleanly seated & intact in rear track (Y = +0.025)
    build_panel(center_x=-0.47, track_y=0.025, base_z=0.020, skew_roll_deg=0.0, skew_yaw_deg=0.0, hikite_side=1)

    # Right Door: Subtly ajar, weathered & skewed off-track (roll 2.1 deg, yaw -2.5 deg) with torn cells & curled flaps!
    right_tears = {
        (2, 4): "open_curled",
        (3, 4): "open_curled",
        (3, 3): "half_peel",
        (2, 3): "half_peel",
        (1, 2): "open_curled",
        (4, 5): "half_peel",
    }
    right_broken = {("v", 3), ("h", 4)}
    build_panel(
        center_x=0.49, track_y=-0.024, base_z=0.020,
        skew_roll_deg=2.1, skew_yaw_deg=-2.6,
        torn_cells=right_tears, broken_bars=right_broken, hikite_side=-1,
    )

    obj_wood = bmesh_to_obj("Shoji_Cedar_Kumiko", bm_wood, "cedar_frame", smooth_angle_deg=38.0)
    add_weighted_normal(obj_wood)
    obj_paper = bmesh_to_obj("Shoji_Washi_Paper", bm_paper, "shoji_paper", smooth_angle_deg=None)
    return [obj_wood, obj_paper]


# ===========================================================================
# ASSET REGISTRY
# ===========================================================================
ASSET_BUILDERS = [
    ("torii", "shinto_torii.glb", build_shinto_torii),
    ("maple", "japanese_maple_tree.glb", build_japanese_maple_tree),
    ("yukimi", "stone_lantern_yukimi.glb", build_stone_lantern_yukimi),
    ("kasuga", "stone_lantern_kasuga.glb", build_stone_lantern_kasuga),
    ("kawara", "kawara_roof_eave.glb", build_kawara_roof_eave),
    ("bucket", "hinoki_bucket.glb", build_hinoki_bucket),
    ("stool", "hinoki_stool.glb", build_hinoki_stool),
    ("tsukubai", "tsukubai_kakehi.glb", build_tsukubai_kakehi),
    ("chochin", "chochin_lantern.glb", build_chochin_lantern),
    ("koi", "koi_fish.glb", build_koi_fish),
    ("shoji", "shoji_screen_pair.glb", build_shoji_screen_pair),
]


# ===========================================================================
# HEADLESS CYCLES STUDIO RENDERER & CONTACT SHEET COMPOSITOR (1600x1000)
# ===========================================================================
# Clean 5x7 bitmap font for crisp native contact-sheet titles (zero external font/PIL deps!)
FONT_5X7 = {
    "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    "B": ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
    "C": ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
    "D": ["11100", "10010", "10001", "10001", "10001", "10010", "11100"],
    "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
    "F": ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
    "G": ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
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
    "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
    " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
    "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
    "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
    ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
    ",": ["00000", "00000", "00000", "00000", "00000", "00100", "01000"],
    "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
    "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
    ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
    "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
    "|": ["00100", "00100", "00100", "00100", "00100", "00100", "00100"],
    ":": ["00000", "00100", "00100", "00000", "00100", "00100", "00000"],
    "_": ["00000", "00000", "00000", "00000", "00000", "00000", "11111"],
    "X": ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
}


def draw_text_np(buf, text, x0, y0_from_top, scale=2, color=(0.94, 0.90, 0.82)):
    """Draw crisp bitmap label onto an RGBA float32 buffer (origin bottom-left for Blender)."""
    H, W, _ = buf.shape
    cx = x0
    for ch in text.upper():
        glyph = FONT_5X7.get(ch, FONT_5X7[" "])
        for row_i, row_str in enumerate(glyph):
            for col_i, bit in enumerate(row_str):
                if bit == "1":
                    for dy in range(scale):
                        for dx in range(scale):
                            px = cx + col_i * scale + dx
                            py_top = y0_from_top + row_i * scale + dy
                            py = H - 1 - py_top
                            if 0 <= px < W and 0 <= py < H:
                                buf[py, px, 0] = color[0]
                                buf[py, px, 1] = color[1]
                                buf[py, px, 2] = color[2]
                                buf[py, px, 3] = 1.0
        cx += 6 * scale


def render_studio_tile(glb_paths_with_offsets, width, height, cam_azimuth_deg=-34.0, cam_elev_deg=18.0, zoom=1.18, samples=32, focus_z_bias=0.48):
    """Import exported GLB(s) cleanly into a studio Cycles CPU scene with 3-point warm Kyoto
    key/rim lighting, matte cyclorama ground, and OpenImageDenoise; return RGBA float32 numpy array."""
    reset_scene()
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transparent_max_bounces = 12
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = 0.25

    imported_objs = []
    for path, offset in glb_paths_with_offsets:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=path)
        new_objs = [o for o in bpy.data.objects if o not in before]
        for o in new_objs:
            if o.parent is None:
                o.location += Vector(offset)
            if o.type == "MESH":
                imported_objs.append(o)

    # Apply rich Cycles studio preview shaders (granite speckle, wood grain, maple leaf alpha cutout, koi Kohaku)
    enhance_materials_for_preview()

    # Compute exact world bounding box across all imported meshes
    bpy.context.view_layer.update()
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for o in imported_objs:
        for corner in o.bound_box:
            wc = o.matrix_world @ Vector(corner)
            mn.x, mn.y, mn.z = min(mn.x, wc.x), min(mn.y, wc.y), min(mn.z, wc.z)
            mx.x, mx.y, mx.z = max(mx.x, wc.x), max(mx.y, wc.y), max(mx.z, wc.z)

    center = Vector(((mn.x + mx.x) * 0.5, (mn.y + mx.y) * 0.5, mn.z + (mx.z - mn.z) * focus_z_bias))
    ext = mx - mn
    radius = max(0.12, max(ext.x, ext.y, ext.z) * 0.58)

    # Warm charcoal-stone studio floor & seamless backdrop
    floor_sz = max(6.0, radius * 14.0)
    bpy.ops.mesh.primitive_plane_add(size=floor_sz, location=(center.x, center.y, mn.z - 0.001))
    floor = bpy.context.active_object
    m_floor = bpy.data.materials.new("_studio_floor")
    m_floor.use_nodes = True
    f_bsdf = m_floor.node_tree.nodes.get("Principled BSDF")
    f_bsdf.inputs["Base Color"].default_value = (0.145, 0.138, 0.128, 1.0)
    f_bsdf.inputs["Roughness"].default_value = 0.82
    floor.data.materials.append(m_floor)

    # Warm Kyoto daylight-dusk studio world gradient
    world = bpy.data.worlds.new("_studio_world")
    scene.world = world
    world.use_nodes = True
    wn = world.node_tree.nodes
    wl = world.node_tree.links
    bg = wn.get("Background")
    bg.inputs["Color"].default_value = (0.16, 0.17, 0.19, 1.0)
    bg.inputs["Strength"].default_value = 0.85

    # 3-Point Kyoto Architectural Studio Lighting (warm autumn sun key + cool sky fill + crisp rim!)
    def add_area_light(name, pos, target, energy, size, color):
        ldata = bpy.data.lights.new(name, type="AREA")
        ldata.energy = energy
        ldata.size = size
        ldata.color = color
        lobj = bpy.data.objects.new(name, ldata)
        scene.collection.objects.link(lobj)
        lobj.location = pos
        d = target - pos
        lobj.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
        return lobj

    # Scale light power smoothly with square of scene distance!
    dist_l = radius * 4.2
    p_scale = (dist_l ** 2) * 1.15
    az = math.radians(cam_azimuth_deg)
    el = math.radians(cam_elev_deg)

    # Key light: warm golden afternoon Kyoto sun (~42 deg right of camera, high)
    key_az = az + math.radians(46)
    key_pos = center + Vector((math.sin(key_az) * dist_l * 0.9, -math.cos(key_az) * dist_l * 0.9, dist_l * 0.95))
    add_area_light("KeySun", key_pos, center, energy=p_scale * 22.0, size=radius * 1.4, color=(1.0, 0.91, 0.78))

    # Cool skylight fill on opposite side
    fill_az = az - math.radians(65)
    fill_pos = center + Vector((math.sin(fill_az) * dist_l * 1.1, -math.cos(fill_az) * dist_l * 1.1, dist_l * 0.65))
    add_area_light("CoolFill", fill_pos, center, energy=p_scale * 8.5, size=radius * 2.6, color=(0.74, 0.84, 1.0))

    # Crisp rim/backlight separating dark cedar, kawara tiles, and bronze from backdrop
    rim_az = az + math.radians(155)
    rim_pos = center + Vector((math.sin(rim_az) * dist_l * 1.0, -math.cos(rim_az) * dist_l * 1.0, dist_l * 0.75))
    add_area_light("RimLight", rim_pos, center, energy=p_scale * 13.5, size=radius * 1.5, color=(1.0, 0.88, 0.72))

    # Camera framed cleanly around bounding box with 50mm architectural lens
    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.lens = 50.0
    cam_data.clip_start = max(0.01, radius * 0.02)
    cam_data.clip_end = max(100.0, radius * 40.0)
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    # Compute tight framing distance from projected bounds
    fov_v = 2.0 * math.atan((cam_data.sensor_width * (height / float(width))) / (2.0 * cam_data.lens))
    fov_h = 2.0 * math.atan(cam_data.sensor_width / (2.0 * cam_data.lens))
    cam_dir = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))).normalized()
    right_c = cam_dir.cross(Vector((0, 0, -1))).normalized()
    up_c = right_c.cross(cam_dir).normalized()

    max_u, max_v = 0.01, 0.01
    for o in imported_objs:
        for corner in o.bound_box:
            rel = (o.matrix_world @ Vector(corner)) - center
            max_u = max(max_u, abs(rel.dot(right_c)))
            max_v = max(max_v, abs(rel.dot(up_c)))

    dist_h = (max_u * zoom) / math.tan(fov_h * 0.5)
    dist_v = (max_v * zoom) / math.tan(fov_v * 0.5)
    cam_dist = max(dist_h, dist_v) + radius * 0.55

    cam_obj.location = center + cam_dir * cam_dist
    cam_obj.rotation_euler = (center - cam_obj.location).to_track_quat("-Z", "Y").to_euler()

    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tf:
        tmp_png = tf.name
    scene.render.filepath = tmp_png
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    bpy.ops.render.render(write_still=True)

    img = bpy.data.images.load(tmp_png)
    arr = np.empty(width * height * 4, dtype=np.float32)
    img.pixels.foreach_get(arr)
    arr = arr.reshape((height, width, 4))
    bpy.data.images.remove(img)
    os.remove(tmp_png)
    return arr


def compose_contact_sheet(out_path, sheet_title, tiles_spec, cols, rows, sheet_w=1600, sheet_h=1000, samples=32):
    """Render each studio tile independently and compose a crisp 1600x1000 labeled contact sheet."""
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    header_h = 46
    pad = 8
    tile_w = (sheet_w - pad * (cols + 1)) // cols
    tile_h = (sheet_h - header_h - pad * (rows + 1)) // rows

    canvas = np.zeros((sheet_h, sheet_w, 4), dtype=np.float32)
    canvas[:, :, 0] = 0.055
    canvas[:, :, 1] = 0.055
    canvas[:, :, 2] = 0.060
    canvas[:, :, 3] = 1.0

    # Subtle gold-vermilion accent bar under top header
    bar_y = sheet_h - header_h
    canvas[bar_y : bar_y + 2, :, 0] = 0.72
    canvas[bar_y : bar_y + 2, :, 1] = 0.20
    canvas[bar_y : bar_y + 2, :, 2] = 0.10
    draw_text_np(canvas, sheet_title, 18, 15, scale=2, color=(0.96, 0.91, 0.82))

    for idx, tspec in enumerate(tiles_spec):
        r = idx // cols
        c = idx % cols
        print(f"  [render] {os.path.basename(out_path)} tile {idx + 1}/{len(tiles_spec)}: {tspec['label']}")
        tile_arr = render_studio_tile(
            tspec["models"],
            tile_w,
            tile_h,
            cam_azimuth_deg=tspec.get("az", -32.0),
            cam_elev_deg=tspec.get("el", 18.0),
            zoom=tspec.get("zoom", 1.18),
            samples=samples,
            focus_z_bias=tspec.get("z_bias", 0.48),
        )
        # Paste tile (y0_from_top -> bottom-left numpy coords)
        x_start = pad + c * (tile_w + pad)
        y_top = header_h + pad + r * (tile_h + pad)
        y_bot = sheet_h - (y_top + tile_h)
        canvas[y_bot : y_bot + tile_h, x_start : x_start + tile_w, :] = tile_arr

        # Translucent dark caption bar along bottom of tile
        cap_h = 34
        canvas[y_bot : y_bot + cap_h, x_start : x_start + tile_w, :3] *= 0.24
        draw_text_np(canvas, tspec["label"], x_start + 10, y_top + tile_h - 24, scale=2, color=(0.98, 0.93, 0.84))
        if tspec.get("sublabel"):
            draw_text_np(canvas, tspec["sublabel"], x_start + tile_w - len(tspec["sublabel"]) * 6 - 10, y_top + tile_h - 19, scale=1, color=(0.82, 0.78, 0.70))

    # Save 1600x1000 PNG natively via Blender Image API
    out_img = bpy.data.images.new("_sheet_out", width=sheet_w, height=sheet_h, alpha=False)
    out_img.pixels.foreach_set(canvas.ravel())
    out_img.filepath_raw = out_path
    out_img.file_format = "PNG"
    out_img.save()
    bpy.data.images.remove(out_img)
    print(f"Saved contact sheet: {out_path}")


# ===========================================================================
# MAIN ENTRYPOINT
# ===========================================================================
def main():
    opts = parse_args()
    os.makedirs(OUT_MODELS_DIR, exist_ok=True)
    os.makedirs(OUT_SHEETS_DIR, exist_ok=True)

    meta_map = {}
    if not opts["render_only"]:
        print("=== SCULPTING & EXPORTING KOMOREBI V2 HERO GLB ASSETS ===")
        for key, filename, builder_fn in ASSET_BUILDERS:
            if opts["only"] and key not in opts["only"]:
                continue
            reset_scene()
            objs = builder_fn()
            out_path = os.path.join(OUT_MODELS_DIR, filename)
            info = finalize_and_export(objs, out_path, snap_base_z=True)
            meta_map[key] = info
            print(
                f"  [OK] {info['file']:28s} | {info['tris']:6d} tris | "
                f"{info['bytes'] / 1024.0:6.1f} KB | "
                f"size={info['size_yup']} minY={info['min_yup'][1]:.3f} | "
                f"mats={info['materials']}"
            )
    else:
        for key, filename, _ in ASSET_BUILDERS:
            p = os.path.join(OUT_MODELS_DIR, filename)
            if os.path.exists(p):
                meta_map[key] = inspect_glb(p)

    # Also ensure metadata is populated for any existing GLBs not rebuilt in --only mode
    for key, filename, _ in ASSET_BUILDERS:
        p = os.path.join(OUT_MODELS_DIR, filename)
        if key not in meta_map and os.path.exists(p):
            meta_map[key] = inspect_glb(p)

    # Save manifest JSON summary alongside script output (in memory / stdout)
    print("\n=== GLB VERIFICATION SUMMARY ===")
    for key, filename, _ in ASSET_BUILDERS:
        if key in meta_map:
            print("META:", json.dumps(meta_map[key]))

    if opts["no_render"]:
        return

    print("\n=== RENDERING 1600x1000 CYCLES STUDIO CONTACT SHEETS ===")
    def mpath(fn):
        return os.path.join(OUT_MODELS_DIR, fn)

    def tri_str(key):
        if key in meta_map:
            return f"{meta_map[key]['tris']} TRIS"
        return ""

    # Sheet 1: Architectural & Garden Hero Quartet (2x2)
    sheet1_tiles = [
        {
            "label": "SHINTO TORII GATE",
            "sublabel": tri_str("torii"),
            "models": [(mpath("shinto_torii.glb"), (0, 0, 0))],
            "az": -26.0, "el": 14.0, "zoom": 1.15, "z_bias": 0.48,
        },
        {
            "label": "JAPANESE MAPLE TREE",
            "sublabel": tri_str("maple"),
            "models": [(mpath("japanese_maple_tree.glb"), (0, 0, 0))],
            "az": -28.0, "el": 16.0, "zoom": 1.14, "z_bias": 0.50,
        },
        {
            "label": "YUKIMI-DORO LANTERN",
            "sublabel": tri_str("yukimi"),
            "models": [(mpath("stone_lantern_yukimi.glb"), (0, 0, 0))],
            "az": -24.0, "el": 16.0, "zoom": 1.14, "z_bias": 0.48,
        },
        {
            "label": "KASUGA-DORO LANTERN",
            "sublabel": tri_str("kasuga"),
            "models": [(mpath("stone_lantern_kasuga.glb"), (0, 0, 0))],
            "az": 36.0, "el": 14.0, "zoom": 1.14, "z_bias": 0.48,
        },
    ]
    compose_contact_sheet(
        os.path.join(OUT_SHEETS_DIR, "komorebi_sheet_1.png"),
        "KOMOREBI V2 - BLENDER 4.5 HERO ARCHITECTURE & FLORA (SHEET 1)",
        sheet1_tiles,
        cols=2, rows=2, sheet_w=1600, sheet_h=1000, samples=opts["samples"],
    )

    # Sheet 2: Kawara Eave, Onsen Props & Shoji Screen (3x2)
    sheet2_tiles = [
        {
            "label": "KAWARA ROOF EAVE",
            "sublabel": tri_str("kawara"),
            "models": [(mpath("kawara_roof_eave.glb"), (0, 0, 0))],
            "az": -32.0, "el": 14.0, "zoom": 1.12, "z_bias": 0.48,
        },
        {
            "label": "HINOKI BUCKET & STOOL",
            "sublabel": f"{meta_map.get('bucket',{}).get('tris',0)}+{meta_map.get('stool',{}).get('tris',0)} TRIS",
            "models": [
                (mpath("hinoki_bucket.glb"), (-0.19, -0.04, 0.0)),
                (mpath("hinoki_stool.glb"), (0.17, 0.04, 0.0)),
            ],
            "az": -34.0, "el": 24.0, "zoom": 1.14, "z_bias": 0.48,
        },
        {
            "label": "TSUKUBAI & KAKEHI",
            "sublabel": tri_str("tsukubai"),
            "models": [(mpath("tsukubai_kakehi.glb"), (0, 0, 0))],
            "az": -36.0, "el": 23.0, "zoom": 1.14, "z_bias": 0.46,
        },
        {
            "label": "CHOCHIN LANTERN",
            "sublabel": tri_str("chochin"),
            "models": [(mpath("chochin_lantern.glb"), (0, 0, 0))],
            "az": -25.0, "el": 14.0, "zoom": 1.14, "z_bias": 0.50,
        },
        {
            "label": "SHOJI SCREEN PAIR",
            "sublabel": tri_str("shoji"),
            "models": [(mpath("shoji_screen_pair.glb"), (0, 0, 0))],
            "az": -20.0, "el": 11.0, "zoom": 1.12, "z_bias": 0.49,
        },
        {
            "label": "NISHIKIGOI KOI",
            "sublabel": tri_str("koi"),
            "models": [(mpath("koi_fish.glb"), (0, 0, 0))],
            "az": -44.0, "el": 28.0, "zoom": 1.12, "z_bias": 0.50,
        },
    ]
    compose_contact_sheet(
        os.path.join(OUT_SHEETS_DIR, "komorebi_sheet_2.png"),
        "KOMOREBI V2 - KAWARA EAVE, ONSEN PROPS & SHOJI (SHEET 2)",
        sheet2_tiles,
        cols=3, rows=2, sheet_w=1600, sheet_h=1000, samples=opts["samples"],
    )


if __name__ == "__main__":
    main()
