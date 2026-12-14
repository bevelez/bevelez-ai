#!/usr/bin/env python3
"""
Craft-v3 Shared Museum-Grade Blender 4.5 LTS Pipeline Core
----------------------------------------------------------
Provides:
  1. Fast vectorized NumPy seamless procedural PBR texture synthesis
     (BaseColor, Tangent-Space Normal Map, Packed ORM [Occlusion/Roughness/Metallic],
     and crisp RGBA alpha-cutout botanical/sail/wing atlases).
  2. Automatic saving of standalone tileable PBR maps to `assets/craft-v3/tex/`
     AND direct glTF 2.0 material wiring (BaseColor, Normal, ORM, Occlusion,
     Alpha MASK, Clearcoat, Emission) for embedded WebP packing inside `.glb`.
  3. Real BVHTree Fibonacci-hemisphere raytraced Vertex Ambient Occlusion baking
     (`COLOR_0` BYTE_COLOR) so every crease, rivet, root, and foliage crown has
     sculptural museum-grade contact shading in Three.js WebGL2 at zero runtime cost.
  4. Geometry helpers (smooth lofts, tapered organic branches, beveled plates,
     fluted columns, weighted normals, cubic/triplanar UV projection, grounding).
  5. Uncompressed glTF 2.0 (.glb) export + binary verification (`inspect_glb`)
     and Cycles + OIDN studio beauty contact-sheet renderer.

Coordinate convention (Blender Z-up -> glTF Y-up with export_yup=True):
  Blender +X -> glTF +X (Starboard / Right)
  Blender +Y -> glTF -Z (Forward / Bow / Nose — Three.js -Z forward!)
  Blender +Z -> glTF +Y (Up, base flush at Y=0.000)
"""

import os
import sys
import math
import json
import struct
import random
import time

import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler, Quaternion
from mathutils.bvhtree import BVHTree

# ==============================================================================
# PATHS
# ==============================================================================
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
CRAFT_ROOT = os.path.join(REPO_ROOT, "assets", "craft-v3")
CRAFT_MODELS_DIR = CRAFT_ROOT
CRAFT_TEX_DIR = os.path.join(CRAFT_ROOT, "tex")
MANIFEST_PATH = os.path.join(CRAFT_ROOT, "manifest.json")
PREVIEW_DIR = (
    "/Users/brandonvelez/.gemini/antigravity/brain/"
    "a61e4a36-da7f-450d-9dc5-505d05ff26dc/previews"
)

os.makedirs(CRAFT_MODELS_DIR, exist_ok=True)
os.makedirs(CRAFT_TEX_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)


# ==============================================================================
# SCENE RESET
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
        bpy.data.node_groups,
    ):
        for item in list(coll):
            coll.remove(item, do_unlink=True)


# ==============================================================================
# VECTORIZED SEAMLESS PROCEDURAL NOISE & PBR TEXTURE SYNTHESIS
# ==============================================================================
def _tileable_value_noise(res, freq, seed=0):
    """Smooth bicubic-like periodic value noise in [0, 1] of shape (res, res)."""
    rng = np.random.default_rng(seed)
    f = max(1, int(freq))
    grid = rng.random((f, f), dtype=np.float32)

    u = np.linspace(0.0, f, res, endpoint=False, dtype=np.float32)
    v = np.linspace(0.0, f, res, endpoint=False, dtype=np.float32)
    ui = np.floor(u).astype(np.int32)
    vi = np.floor(v).astype(np.int32)
    uf = u - ui
    vf = v - vi
    # Quintic smoothstep
    su = uf * uf * uf * (uf * (uf * 6.0 - 15.0) + 10.0)
    sv = vf * vf * vf * (vf * (vf * 6.0 - 15.0) + 10.0)

    u0 = ui % f
    u1 = (ui + 1) % f
    v0 = vi % f
    v1 = (vi + 1) % f

    c00 = grid[np.ix_(v0, u0)]
    c10 = grid[np.ix_(v0, u1)]
    c01 = grid[np.ix_(v1, u0)]
    c11 = grid[np.ix_(v1, u1)]

    su2 = su[None, :]
    sv2 = sv[:, None]
    nx0 = c00 * (1.0 - su2) + c10 * su2
    nx1 = c01 * (1.0 - su2) + c11 * su2
    return nx0 * (1.0 - sv2) + nx1 * sv2


def fbm_tileable(res, base_freq=4, octaves=5, persistence=0.52, seed=42, scale_x=1.0, scale_y=1.0):
    """Multi-octave seamless tileable fBm in [0, 1], supports anisotropic stretching."""
    acc = np.zeros((res, res), dtype=np.float32)
    amp = 1.0
    norm = 0.0
    for o in range(octaves):
        fx = max(1, int(round(base_freq * (2 ** o) * scale_x)))
        fy = max(1, int(round(base_freq * (2 ** o) * scale_y)))
        if fx == fy:
            n = _tileable_value_noise(res, fx, seed=seed + o * 97)
        else:
            # Anisotropic tileable noise
            rng = np.random.default_rng(seed + o * 97)
            grid = rng.random((fy, fx), dtype=np.float32)
            u = np.linspace(0.0, fx, res, endpoint=False, dtype=np.float32)
            v = np.linspace(0.0, fy, res, endpoint=False, dtype=np.float32)
            ui = np.floor(u).astype(np.int32)
            vi = np.floor(v).astype(np.int32)
            uf = u - ui
            vf = v - vi
            su = uf * uf * (3.0 - 2.0 * uf)
            sv = vf * vf * (3.0 - 2.0 * vf)
            c00 = grid[np.ix_(vi % fy, ui % fx)]
            c10 = grid[np.ix_(vi % fy, (ui + 1) % fx)]
            c01 = grid[np.ix_((vi + 1) % fy, ui % fx)]
            c11 = grid[np.ix_((vi + 1) % fy, (ui + 1) % fx)]
            n = (c00 * (1 - su[None, :]) + c10 * su[None, :]) * (1 - sv[:, None]) + (
                c01 * (1 - su[None, :]) + c11 * su[None, :]
            ) * sv[:, None]
        acc += n * amp
        norm += amp
        amp *= persistence
    return acc / max(norm, 1e-6)


def worley_tileable(res, cells=8, seed=101):
    """Fast periodic cellular Worley F1 and F2-F1 edge distance maps in [0, 1]."""
    rng = np.random.default_rng(seed)
    c = int(cells)
    pts_x = (np.arange(c)[None, :] + rng.random((c, c))) / c
    pts_y = (np.arange(c)[:, None] + rng.random((c, c))) / c
    px = pts_x.ravel()
    py = pts_y.ravel()

    yy, xx = np.mgrid[0:res, 0:res].astype(np.float32) / res
    d1 = np.full((res, res), 1e9, dtype=np.float32)
    d2 = np.full((res, res), 1e9, dtype=np.float32)
    for k in range(len(px)):
        dx = np.abs(xx - px[k])
        dx = np.minimum(dx, 1.0 - dx)
        dy = np.abs(yy - py[k])
        dy = np.minimum(dy, 1.0 - dy)
        dist = np.sqrt(dx * dx + dy * dy) * c
        mask1 = dist < d1
        d2 = np.where(mask1, d1, np.minimum(d2, dist))
        d1 = np.where(mask1, dist, d1)
    return np.clip(d1, 0.0, 1.0), np.clip(d2 - d1, 0.0, 1.0)


def height_to_normal(height, strength=3.0):
    """Compute OpenGL/glTF tangent-space normal map (R,G,B in [0,1]) from heightfield."""
    gx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * 0.5 * strength
    gy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * 0.5 * strength
    nx = -gx
    ny = -gy
    nz = np.ones_like(height)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    rgb = np.stack([nx * inv * 0.5 + 0.5, ny * inv * 0.5 + 0.5, nz * inv * 0.5 + 0.5], axis=-1)
    return np.clip(rgb, 0.0, 1.0)


def _lerp_rgb(c0, c1, t):
    t3 = np.clip(t, 0.0, 1.0)[..., None]
    return np.array(c0, dtype=np.float32) * (1.0 - t3) + np.array(c1, dtype=np.float32) * t3


def _smoothstep(e0, e1, x):
    d = e1 - e0
    d = np.where(np.abs(d) < 1e-6, 1e-6, d)
    t = np.clip((x - e0) / d, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def generate_pbr_maps(kind, res=512):
    """
    Generate dict with:
      'albedo': (res, res, 4) float32 [0..1] (sRGB visual values)
      'normal': (res, res, 3) float32 [0..1] (tangent space)
      'orm':    (res, res, 3) float32 [0..1] (R=AO, G=Roughness, B=Metallic)
      'has_alpha': bool
    """
    yy, xx = np.mgrid[0:res, 0:res].astype(np.float32) / res
    has_alpha = False
    alpha = np.ones((res, res), dtype=np.float32)

    if kind == "mossy_granite":
        n1 = fbm_tileable(res, 4, 5, 0.55, seed=11)
        n2 = fbm_tileable(res, 16, 4, 0.5, seed=12)
        f1, edge = worley_tileable(res, 7, seed=13)
        speck = fbm_tileable(res, 32, 2, 0.5, seed=14)
        h = 0.52 * n1 + 0.25 * n2 + 0.15 * (1.0 - f1) + 0.08 * speck
        granite = _lerp_rgb((0.22, 0.23, 0.21), (0.48, 0.47, 0.43), h)
        granite = _lerp_rgb(granite, (0.14, 0.14, 0.13), _smoothstep(0.65, 0.92, speck) * 0.45)
        # Moss patches in crevices & pockets
        moss_mask = _smoothstep(0.47, 0.68, fbm_tileable(res, 3, 4, 0.55, seed=15) * 0.7 + (1.0 - edge) * 0.35)
        moss_col = _lerp_rgb((0.08, 0.19, 0.05), (0.24, 0.39, 0.10), n2)
        rgb = granite * (1.0 - moss_mask[..., None]) + moss_col * moss_mask[..., None]
        h_total = h * (1.0 - moss_mask * 0.3) + moss_mask * (0.22 + 0.25 * n2)
        normal = height_to_normal(h_total, 4.5)
        ao = np.clip(0.62 + 0.38 * h - 0.18 * (1.0 - edge), 0.4, 1.0)
        rough = np.clip(0.82 - 0.18 * n2 + 0.14 * moss_mask, 0.55, 0.96)
        metal = np.zeros_like(rough)

    elif kind == "velvet_moss":
        n1 = fbm_tileable(res, 5, 5, 0.56, seed=21)
        n2 = fbm_tileable(res, 24, 3, 0.55, seed=22)
        f1, _ = worley_tileable(res, 10, seed=23)
        h = 0.45 * n1 + 0.35 * (1.0 - f1) + 0.20 * n2
        rgb = _lerp_rgb((0.04, 0.11, 0.025), (0.17, 0.33, 0.07), h)
        rgb = _lerp_rgb(rgb, (0.31, 0.45, 0.12), _smoothstep(0.66, 0.90, h) * 0.65)
        normal = height_to_normal(h, 5.2)
        ao = np.clip(0.45 + 0.55 * h, 0.35, 1.0)
        rough = np.clip(0.88 - 0.12 * n2, 0.72, 0.98)
        metal = np.zeros_like(rough)

    elif kind == "gnarled_bark":
        # Vertical deep bark furrows + subtle lichen/moss
        furrow = fbm_tileable(res, 6, 5, 0.55, seed=31, scale_x=2.6, scale_y=0.45)
        fine = fbm_tileable(res, 18, 4, 0.52, seed=32, scale_x=2.0, scale_y=0.7)
        ridges = 1.0 - np.abs(furrow * 2.0 - 1.0)
        h = 0.65 * (ridges ** 1.4) + 0.35 * fine
        rgb = _lerp_rgb((0.09, 0.068, 0.052), (0.26, 0.20, 0.155), h)
        moss = _smoothstep(0.62, 0.80, fbm_tileable(res, 4, 4, 0.55, seed=33)) * (1.0 - ridges)
        rgb = rgb * (1.0 - moss[..., None] * 0.75) + np.array([0.11, 0.22, 0.06], dtype=np.float32) * (moss[..., None] * 0.75)
        normal = height_to_normal(h, 6.0)
        ao = np.clip(0.48 + 0.52 * h, 0.38, 1.0)
        rough = np.clip(0.86 - 0.10 * ridges, 0.70, 0.96)
        metal = np.zeros_like(rough)

    elif kind == "fern_frond_atlas":
        has_alpha = True
        # Symmetrical arched botanical pinnate fern frond (v=0 base -> v=1 tip)
        u = xx - 0.5
        v = yy
        # Slight organic S-curve along frond spine
        spine = 0.025 * np.sin(v * math.pi * 1.4)
        du = u - spine
        ad = np.abs(du)
        # Overall frond envelope tapers from base to pointed tip
        env = 0.44 * np.sin(np.clip(v, 0.0, 1.0) ** 0.72 * math.pi) * (1.0 - 0.18 * v)
        # 18 alternating pinnae pairs along v
        n_pinnae = 17.0
        pv = v * n_pinnae + np.where(du >= 0, 0.0, 0.25)
        pf = pv - np.floor(pv)
        # Swept-forward pinna angle
        swept = pf - ad * 1.55
        pinna_w = np.clip(1.0 - np.abs(swept - 0.42) * 2.55, 0.0, 1.0)
        # Micro serration along each leaflet
        serr = 0.82 + 0.18 * np.sin(ad * 95.0)
        leaflet = _smoothstep(0.12, 0.30, pinna_w * serr) * _smoothstep(env + 0.02, env - 0.03, ad)
        # Central rachis stem
        stem_w = 0.016 * (1.0 - 0.75 * v)
        stem = _smoothstep(stem_w + 0.005, stem_w - 0.003, ad) * _smoothstep(0.0, 0.03, v) * _smoothstep(1.0, 0.94, v)
        alpha = np.clip(np.maximum(leaflet, stem), 0.0, 1.0)
        alpha = np.where(v < 0.04, stem, alpha)

        n_var = fbm_tileable(res, 8, 4, 0.5, seed=41)
        vein = np.exp(-((np.abs(swept - 0.42)) * 24.0) ** 2) * 0.35
        tip_glow = _smoothstep(0.25, 0.95, v) * 0.35 + _smoothstep(0.0, 0.35, ad) * 0.25
        rgb = _lerp_rgb((0.06, 0.21, 0.05), (0.19, 0.44, 0.11), np.clip(tip_glow + 0.35 * n_var, 0.0, 1.0))
        rgb = _lerp_rgb(rgb, (0.34, 0.56, 0.16), vein)
        # Darker stem
        rgb = rgb * (1.0 - stem[..., None] * 0.45) + np.array([0.09, 0.16, 0.04], dtype=np.float32) * (stem[..., None] * 0.45)
        h = alpha * (0.4 + 0.4 * vein + 0.2 * n_var) + stem * 0.5
        normal = height_to_normal(h, 3.5)
        ao = np.clip(0.65 + 0.35 * (v * 0.6 + ad * 0.8), 0.5, 1.0)
        rough = np.clip(0.46 + 0.16 * n_var - 0.08 * vein, 0.32, 0.68)
        metal = np.zeros_like(rough)

    elif kind == "sakura_blossom_atlas":
        has_alpha = True
        rng = np.random.default_rng(51)
        alpha = np.zeros((res, res), dtype=np.float32)
        rgb = np.zeros((res, res, 3), dtype=np.float32)
        h = np.zeros((res, res), dtype=np.float32)
        # Draw 18 overlapping 5-petal sakura blossoms + tiny twigs
        # Fine dark twigs radiating from bottom center
        for ang, length in [(-0.5, 0.52), (0.0, 0.64), (0.48, 0.54), (-0.24, 0.58), (0.24, 0.58)]:
            dx = xx - 0.5
            dy = yy - 0.08
            ca, sa = math.cos(ang), math.sin(ang)
            rx = dx * ca - dy * sa
            ry = dx * sa + dy * ca
            twig = _smoothstep(0.011, 0.005, np.abs(rx)) * _smoothstep(0.0, 0.04, ry) * _smoothstep(length, length - 0.06, ry)
            m = twig > alpha
            alpha = np.maximum(alpha, twig)
            rgb = np.where(m[..., None], np.array([0.16, 0.11, 0.09], dtype=np.float32), rgb)
            h = np.maximum(h, twig * 0.35)

        centers = [
            (0.50, 0.56, 0.15), (0.31, 0.52, 0.14), (0.69, 0.50, 0.14),
            (0.42, 0.72, 0.14), (0.60, 0.70, 0.13), (0.24, 0.68, 0.12),
            (0.76, 0.66, 0.12), (0.50, 0.84, 0.12), (0.35, 0.34, 0.13),
            (0.65, 0.34, 0.13), (0.50, 0.38, 0.14), (0.22, 0.38, 0.11),
            (0.78, 0.38, 0.11), (0.38, 0.20, 0.10), (0.62, 0.20, 0.10),
            (0.50, 0.22, 0.11), (0.32, 0.82, 0.10), (0.68, 0.80, 0.10),
        ]
        for idx, (cx, cy, rad) in enumerate(centers):
            dx = xx - cx
            dy = yy - cy
            r = np.sqrt(dx * dx + dy * dy)
            ang = np.arctan2(dy, dx) + idx * 0.65
            # 5 notched sakura petals
            pet = 0.68 + 0.32 * np.cos(5.0 * ang) - 0.09 * np.cos(10.0 * ang)
            petal_r = rad * pet
            mask = _smoothstep(petal_r + 0.008, petal_r - 0.008, r)
            # Blush center -> soft pearl-pink rim
            t_r = np.clip(r / max(rad, 1e-4), 0.0, 1.0)
            tint = 0.86 + 0.14 * rng.random()
            pcol = _lerp_rgb((0.92, 0.42, 0.56), (0.99 * tint, 0.88 * tint, 0.92 * tint), _smoothstep(0.10, 0.85, t_r))
            # Golden-rose stamen dot
            stamen = _smoothstep(rad * 0.22, rad * 0.08, r)
            pcol = _lerp_rgb(pcol, (0.95, 0.72, 0.28), stamen * 0.75)
            # Composite front-to-back with soft lighting depth
            w = mask[..., None]
            rgb = rgb * (1.0 - w) + pcol * w
            alpha = np.maximum(alpha, mask)
            h = np.maximum(h, mask * (0.45 + 0.45 * (1.0 - t_r)))

        # Premultiply edge padding so mipmaps don't bleed black
        bg_pad = np.array([0.96, 0.78, 0.84], dtype=np.float32)
        rgb = np.where(alpha[..., None] > 0.05, rgb, bg_pad)
        normal = height_to_normal(h, 3.2)
        ao = np.clip(0.72 + 0.28 * h, 0.6, 1.0)
        rough = np.full((res, res), 0.48, dtype=np.float32)
        metal = np.zeros_like(rough)

    elif kind == "maple_leaf_atlas":
        has_alpha = True
        rng = np.random.default_rng(61)
        alpha = np.zeros((res, res), dtype=np.float32)
        rgb = np.zeros((res, res, 3), dtype=np.float32)
        h = np.zeros((res, res), dtype=np.float32)
        # 14 crisp 7-lobed Japanese Acer palmatum maple leaves in crimson/vermilion/gold
        leaves = [
            (0.50, 0.54, 0.21, 0.0, (0.76, 0.11, 0.03), (0.94, 0.34, 0.06)),
            (0.28, 0.52, 0.18, 0.5, (0.64, 0.07, 0.03), (0.88, 0.22, 0.04)),
            (0.72, 0.52, 0.18, -0.5, (0.82, 0.16, 0.04), (0.97, 0.48, 0.08)),
            (0.40, 0.76, 0.17, 0.25, (0.86, 0.24, 0.04), (0.98, 0.58, 0.10)),
            (0.62, 0.74, 0.17, -0.3, (0.70, 0.08, 0.03), (0.92, 0.28, 0.05)),
            (0.24, 0.72, 0.14, 0.8, (0.78, 0.14, 0.04), (0.95, 0.42, 0.07)),
            (0.76, 0.72, 0.14, -0.8, (0.62, 0.06, 0.03), (0.85, 0.20, 0.04)),
            (0.50, 0.86, 0.14, 0.1, (0.90, 0.32, 0.05), (0.99, 0.65, 0.12)),
            (0.36, 0.32, 0.16, 0.4, (0.58, 0.06, 0.03), (0.84, 0.18, 0.04)),
            (0.64, 0.32, 0.16, -0.4, (0.74, 0.12, 0.03), (0.93, 0.36, 0.06)),
            (0.50, 0.28, 0.16, -0.1, (0.68, 0.09, 0.03), (0.90, 0.26, 0.05)),
            (0.22, 0.34, 0.13, 0.7, (0.82, 0.18, 0.04), (0.96, 0.46, 0.08)),
            (0.78, 0.34, 0.13, -0.7, (0.64, 0.07, 0.03), (0.88, 0.22, 0.04)),
            (0.50, 0.16, 0.12, 0.2, (0.55, 0.05, 0.03), (0.80, 0.16, 0.04)),
        ]
        n_var = fbm_tileable(res, 10, 3, 0.5, seed=62)
        for cx, cy, rad, rot, c_base, c_tip in leaves:
            dx = xx - cx
            dy = yy - cy
            ca, sa = math.cos(rot), math.sin(rot)
            lx = dx * ca - dy * sa
            ly = dx * sa + dy * ca
            r = np.sqrt(lx * lx + ly * ly)
            ang = np.arctan2(ly, lx) - math.pi * 0.5
            # 7 slender pointed palmate maple lobes
            lobes = np.zeros_like(ang)
            for l_ang, l_len in [
                (0.0, 1.05), (-0.52, 0.94), (0.52, 0.94),
                (-1.08, 0.78), (1.08, 0.78), (-1.68, 0.54), (1.68, 0.54)
            ]:
                da = np.arctan2(np.sin(ang - l_ang), np.cos(ang - l_ang))
                lobe = l_len * np.exp(-(da / 0.21) ** 2)
                lobes = np.maximum(lobes, lobe)
            # Fine edge serration
            serr = 0.94 + 0.06 * np.sin(ang * 28.0)
            leaf_r = rad * (0.20 + 0.80 * lobes) * serr
            mask = _smoothstep(leaf_r + 0.006, leaf_r - 0.006, r)
            t_r = np.clip(r / max(rad, 1e-4), 0.0, 1.0)
            lcol = _lerp_rgb(c_base, c_tip, np.clip(t_r * 0.85 + n_var * 0.25, 0.0, 1.0))
            w = mask[..., None]
            rgb = rgb * (1.0 - w) + lcol * w
            alpha = np.maximum(alpha, mask)
            h = np.maximum(h, mask * (0.4 + 0.5 * lobes))

        rgb = np.where(alpha[..., None] > 0.05, rgb, np.array([0.72, 0.14, 0.04], dtype=np.float32))
        normal = height_to_normal(h, 3.6)
        ao = np.clip(0.68 + 0.32 * h, 0.52, 1.0)
        rough = np.clip(0.46 + 0.16 * n_var, 0.34, 0.66)
        metal = np.zeros_like(rough)

    elif kind == "cypress_foliage_atlas":
        has_alpha = True
        rng = np.random.default_rng(71)
        alpha = np.zeros((res, res), dtype=np.float32)
        rgb = np.zeros((res, res, 3), dtype=np.float32)
        h = np.zeros((res, res), dtype=np.float32)
        n_fine = fbm_tileable(res, 18, 4, 0.55, seed=72)
        # Feathery Monterey cypress / coastal redwood layered sprays
        sprays = [
            (0.50, 0.52, 0.38, 0.30, 0.0),
            (0.30, 0.44, 0.28, 0.22, 0.35),
            (0.70, 0.44, 0.28, 0.22, -0.35),
            (0.44, 0.72, 0.26, 0.20, 0.15),
            (0.62, 0.70, 0.24, 0.19, -0.2),
            (0.36, 0.28, 0.24, 0.18, 0.45),
            (0.64, 0.28, 0.24, 0.18, -0.45),
        ]
        for idx, (cx, cy, rx, ry, rot) in enumerate(sprays):
            dx = (xx - cx)
            dy = (yy - cy)
            ca, sa = math.cos(rot), math.sin(rot)
            lx = (dx * ca - dy * sa) / rx
            ly = (dx * sa + dy * ca) / ry
            d = np.sqrt(lx * lx + ly * ly)
            ang = np.arctan2(ly, lx)
            tuft = 0.75 + 0.25 * np.sin(ang * 13.0 + idx) * np.cos(ang * 5.0) + (n_fine - 0.5) * 0.42
            mask = _smoothstep(tuft + 0.08, tuft - 0.06, d)
            shade = np.clip(0.35 + 0.45 * (1.0 - d) + 0.3 * n_fine + 0.15 * cy, 0.0, 1.0)
            col = _lerp_rgb((0.055, 0.14, 0.065), (0.20, 0.36, 0.14), shade)
            # Warm sunlit cypress tips
            col = _lerp_rgb(col, (0.34, 0.44, 0.17), _smoothstep(0.65, 0.95, shade) * 0.45)
            w = mask[..., None]
            rgb = rgb * (1.0 - w) + col * w
            alpha = np.maximum(alpha, mask)
            h = np.maximum(h, mask * shade)

        rgb = np.where(alpha[..., None] > 0.05, rgb, np.array([0.10, 0.22, 0.09], dtype=np.float32))
        normal = height_to_normal(h, 4.2)
        ao = np.clip(0.58 + 0.42 * h, 0.45, 1.0)
        rough = np.clip(0.62 + 0.18 * n_fine, 0.48, 0.84)
        metal = np.zeros_like(rough)

    elif kind == "butterfly_wing_atlas":
        has_alpha = True
        # Right-wing UV space (u=0 body hinge -> u=1 wingtip, v=0 hind tail -> v=1 forewing tip)
        u = xx
        v = yy
        # Forewing (upper lobe) + Hindwing (lower lobe with swallowtail)
        # Forewing ellipse
        fx = (u - 0.46) / 0.48
        fy = (v - 0.67 - 0.12 * u) / 0.26
        fore = np.sqrt(fx * fx + fy * fy)
        # Hindwing ellipse
        hx = (u - 0.36) / 0.36
        hy = (v - 0.32 + 0.06 * u) / 0.24
        hind = np.sqrt(hx * hx + hy * hy)
        # Delicate swallowtail extension
        tx = (u - 0.26) / 0.055
        ty = (v - 0.09) / 0.12
        tail = np.sqrt(tx * tx + ty * ty)
        d = np.minimum(np.minimum(fore, hind), tail)
        # Scalloped wing margin
        ang = np.arctan2(v - 0.5, u + 0.05)
        d = d - 0.025 * np.sin(ang * 18.0)
        alpha = _smoothstep(1.02, 0.96, d) * _smoothstep(0.01, 0.04, u)

        # Iridescent sapphire-morpho + warm amber-gold swallowtail veins
        rad = np.sqrt((u * 0.95) ** 2 + ((v - 0.52) * 1.1) ** 2)
        rgb = _lerp_rgb((0.06, 0.28, 0.92), (0.14, 0.78, 0.96), _smoothstep(0.15, 0.62, rad))
        # Warm golden-amber glowing eye-band accent
        amber = _smoothstep(0.42, 0.58, rad) * _smoothstep(0.76, 0.62, rad)
        rgb = _lerp_rgb(rgb, (0.98, 0.66, 0.14), amber * 0.55)
        # Velvet ebony dark outer border & radiating veins
        border = _smoothstep(0.72, 0.88, d)
        veins = np.exp(-((np.sin(ang * 9.0)) * 7.5) ** 2) * _smoothstep(0.08, 0.35, u)
        ebony = np.clip(border + veins * 0.65, 0.0, 1.0)
        rgb = _lerp_rgb(rgb, (0.04, 0.035, 0.05), ebony)
        # Pearl margin dots along dark border
        dots = _smoothstep(0.84, 0.88, d) * _smoothstep(0.95, 0.91, d) * _smoothstep(0.55, 0.85, np.sin(ang * 24.0))
        rgb = _lerp_rgb(rgb, (0.98, 0.96, 0.88), dots)
        rgb = np.where(alpha[..., None] > 0.05, rgb, np.array([0.06, 0.05, 0.07], dtype=np.float32))
        h = alpha * (0.5 + 0.25 * veins)
        normal = height_to_normal(h, 2.2)
        ao = np.ones_like(alpha)
        rough = np.clip(0.30 + 0.35 * border, 0.22, 0.72)
        metal = np.clip(0.45 * (1.0 - ebony), 0.0, 0.55)

    elif kind == "koi_scales":
        # Wet shimmering Kohaku/Sanke koi scales
        # Diamond overlapping scale pattern
        sx = xx * 28.0
        sy = yy * 18.0
        row = np.floor(sy)
        fx = (sx + 0.5 * (row % 2)) % 1.0 - 0.5
        fy = sy % 1.0 - 0.5
        scale_r = np.sqrt(fx * fx + fy * fy)
        scale_h = _smoothstep(0.55, 0.15, scale_r)
        # Organic vermilion-orange Kohaku blotches + crisp ink Sumi accents
        n_hi = fbm_tileable(res, 3, 4, 0.52, seed=81)
        n_sumi = fbm_tileable(res, 5, 3, 0.5, seed=82)
        hi_mask = _smoothstep(0.47, 0.55, n_hi)
        sumi_mask = _smoothstep(0.71, 0.76, n_sumi)
        ivory = _lerp_rgb((0.88, 0.86, 0.83), (0.99, 0.97, 0.94), scale_h)
        vermilion = _lerp_rgb((0.78, 0.14, 0.03), (0.98, 0.32, 0.06), scale_h)
        rgb = ivory * (1.0 - hi_mask[..., None]) + vermilion * hi_mask[..., None]
        rgb = rgb * (1.0 - sumi_mask[..., None]) + np.array([0.04, 0.04, 0.05], dtype=np.float32) * sumi_mask[..., None]
        normal = height_to_normal(scale_h, 2.8)
        ao = np.clip(0.78 + 0.22 * scale_h, 0.65, 1.0)
        rough = np.clip(0.14 + 0.10 * (1.0 - scale_h), 0.10, 0.28)
        metal = np.full_like(rough, 0.08)

    elif kind == "mushroom_cap":
        # Radial translucent cap (u=angle, v=center->rim)
        n1 = fbm_tileable(res, 6, 4, 0.5, seed=91)
        gills = 0.5 + 0.5 * np.sin(xx * math.pi * 64.0)
        rgb = _lerp_rgb((0.84, 0.66, 0.42), (0.46, 0.86, 0.82), _smoothstep(0.45, 0.96, yy))
        rgb = _lerp_rgb(rgb, (0.96, 0.92, 0.80), 0.22 * n1)
        h = 0.35 * gills * _smoothstep(0.2, 0.9, yy) + 0.3 * n1
        normal = height_to_normal(h, 2.5)
        ao = np.clip(0.72 + 0.28 * yy, 0.6, 1.0)
        rough = np.clip(0.32 + 0.18 * n1, 0.22, 0.55)
        metal = np.zeros_like(rough)

    elif kind == "brushed_engraved_brass":
        brush = fbm_tileable(res, 8, 4, 0.5, seed=101, scale_x=0.4, scale_y=4.5)
        patina = fbm_tileable(res, 4, 4, 0.55, seed=102)
        # Fine astronomical tick engravings & border groove lines
        ticks = _smoothstep(0.88, 0.96, np.sin(xx * math.pi * 60.0)) * _smoothstep(0.12, 0.18, np.abs(yy - 0.5)) * _smoothstep(0.35, 0.28, np.abs(yy - 0.5))
        grooves = np.exp(-((np.abs(yy - 0.12)) * 80.0) ** 2) + np.exp(-((np.abs(yy - 0.88)) * 80.0) ** 2)
        engrave = np.clip(ticks * 0.7 + grooves * 0.8, 0.0, 1.0)
        h = 0.55 + 0.15 * brush - 0.35 * engrave
        rgb = _lerp_rgb((0.52, 0.37, 0.14), (0.88, 0.72, 0.34), 0.55 * brush + 0.45 * (1.0 - patina))
        rgb = _lerp_rgb(rgb, (0.19, 0.14, 0.06), engrave * 0.85)
        normal = height_to_normal(h, 3.8)
        ao = np.clip(0.88 - 0.38 * engrave - 0.10 * patina, 0.4, 1.0)
        rough = np.clip(0.24 + 0.20 * patina + 0.25 * engrave, 0.16, 0.68)
        metal = np.clip(0.94 - 0.25 * engrave - 0.10 * patina, 0.55, 0.98)

    elif kind == "weathered_mahogany":
        grain = fbm_tileable(res, 6, 5, 0.55, seed=111, scale_x=0.35, scale_y=4.0)
        # Plank seams across Y (8 planks)
        plank_y = (yy * 8.0) % 1.0
        seam = np.exp(-((np.minimum(plank_y, 1.0 - plank_y)) * 32.0) ** 2)
        plank_id = np.floor(yy * 8.0) / 8.0
        plank_var = np.sin(plank_id * 31.7) * 0.12
        # Caulked plank rivets
        riv_x = ((xx * 4.0 + 0.5 * (np.floor(yy * 8.0) % 2)) % 1.0)
        rivet = np.exp(-(((riv_x - 0.05) * 40.0) ** 2 + ((plank_y - 0.5) * 18.0) ** 2))
        h = 0.6 + 0.22 * grain - 0.45 * seam + 0.2 * rivet
        rgb = _lerp_rgb((0.16, 0.055, 0.025), (0.42, 0.17, 0.075), np.clip(grain + plank_var, 0.0, 1.0))
        rgb = _lerp_rgb(rgb, (0.04, 0.02, 0.015), seam * 0.9)
        rgb = _lerp_rgb(rgb, (0.58, 0.44, 0.18), rivet * 0.85)
        normal = height_to_normal(h, 4.0)
        ao = np.clip(0.90 - 0.45 * seam, 0.4, 1.0)
        rough = np.clip(0.36 + 0.24 * (1.0 - grain) + 0.30 * seam, 0.24, 0.82)
        metal = np.clip(rivet * 0.85, 0.0, 0.9)

    elif kind == "cursed_oak_verdigris":
        grain = fbm_tileable(res, 7, 5, 0.56, seed=121, scale_x=0.4, scale_y=4.2)
        plank_y = (yy * 7.0) % 1.0
        seam = np.exp(-((np.minimum(plank_y, 1.0 - plank_y)) * 28.0) ** 2)
        brine = fbm_tileable(res, 4, 4, 0.55, seed=122)
        verd = _smoothstep(0.54, 0.74, brine)
        h = 0.55 + 0.28 * grain - 0.48 * seam
        oak = _lerp_rgb((0.08, 0.085, 0.078), (0.24, 0.23, 0.19), grain)
        rgb = _lerp_rgb(oak, (0.11, 0.34, 0.28), verd * 0.65)
        rgb = _lerp_rgb(rgb, (0.025, 0.03, 0.03), seam * 0.92)
        normal = height_to_normal(h, 4.8)
        ao = np.clip(0.86 - 0.48 * seam, 0.35, 1.0)
        rough = np.clip(0.58 + 0.24 * (1.0 - verd) + 0.18 * seam, 0.38, 0.92)
        metal = np.zeros_like(rough)

    elif kind == "tattered_sail_atlas":
        has_alpha = True
        weave = 0.5 + 0.25 * np.sin(xx * math.pi * 128.0) + 0.25 * np.sin(yy * math.pi * 128.0)
        n_stain = fbm_tileable(res, 4, 5, 0.55, seed=131)
        n_tear = fbm_tileable(res, 6, 4, 0.58, seed=132, scale_x=1.8, scale_y=0.9)
        # Vertical stitched canvas panel seams
        seam_x = np.exp(-(((xx * 6.0) % 1.0 - 0.5) * 40.0) ** 2)
        # Ragged bottom hem (v near 0) + wind-torn holes
        hem_line = 0.14 + 0.22 * n_tear + 0.07 * np.sin(xx * math.pi * 9.0)
        hem_mask = _smoothstep(hem_line - 0.02, hem_line + 0.02, yy)
        holes = _smoothstep(0.75, 0.80, fbm_tileable(res, 5, 4, 0.56, seed=133)) * _smoothstep(0.75, 0.25, yy)
        alpha = np.clip(hem_mask * (1.0 - holes), 0.0, 1.0)

        rgb = _lerp_rgb((0.46, 0.50, 0.45), (0.78, 0.81, 0.74), n_stain * 0.7 + weave * 0.3)
        # Dark mildew & salt rot along torn edges
        edge_rot = _smoothstep(hem_line + 0.14, hem_line, yy)
        rgb = _lerp_rgb(rgb, (0.14, 0.22, 0.19), edge_rot * 0.65)
        rgb = _lerp_rgb(rgb, (0.28, 0.32, 0.29), seam_x * 0.4)
        h = 0.5 + 0.18 * weave + 0.22 * seam_x + 0.15 * n_stain
        normal = height_to_normal(h, 2.8)
        ao = np.clip(0.84 - 0.25 * edge_rot, 0.45, 1.0)
        rough = np.clip(0.84 + 0.10 * weave, 0.72, 0.96)
        metal = np.zeros_like(rough)

    elif kind == "goretex_ripstop_fabric":
        # Technical alpine Gore-Tex ripstop nylon micro-grid + organic cloth drape folds!
        rip_x = np.exp(-(((xx * 64.0) % 1.0 - 0.5) * 28.0) ** 2)
        rip_y = np.exp(-(((yy * 64.0) % 1.0 - 0.5) * 28.0) ** 2)
        rip = np.maximum(rip_x, rip_y)
        # Organic soft jacket crease folds (multi-scale diagonal smooth fbm)
        folds1 = fbm_tileable(res, 4, 4, 0.52, seed=291, scale_x=1.6, scale_y=0.7)
        folds2 = fbm_tileable(res, 9, 4, 0.54, seed=292, scale_x=0.8, scale_y=1.9)
        h = 0.50 + 0.24 * folds1 + 0.14 * folds2 + 0.08 * rip
        rgb = _lerp_rgb((0.76, 0.78, 0.82), (0.96, 0.97, 1.00), np.clip(0.55 * folds1 + 0.35 * folds2 + 0.10 * rip, 0.0, 1.0))
        normal = height_to_normal(h, 2.2)
        ao = np.clip(0.84 + 0.16 * folds1 - 0.04 * rip, 0.65, 1.0)
        rough = np.clip(0.68 + 0.14 * (1.0 - folds1) - 0.05 * rip, 0.54, 0.88)
        metal = np.full_like(rough, 0.02)

    elif kind == "dirigible_canvas":
        # Museum-grade 1889 oiled vintage silk-linen dirigible fabric (ZERO graph-paper grid!)
        # Fine micro-woven linen twill + warm sunlit champagne/parchment patina + delicate stitched longitudinal gores
        weave_u = np.sin(xx * math.pi * 220.0)
        weave_v = np.sin(yy * math.pi * 220.0)
        weave = 0.5 + 0.25 * weave_u + 0.25 * weave_v
        n_patina = fbm_tileable(res, 4, 5, 0.54, seed=141)
        n_weather = fbm_tileable(res, 8, 4, 0.52, seed=142, scale_x=0.6, scale_y=1.8)
        # Subtle alternating oiled-silk panel sheen across 16 longitudinal gores (along U)
        gore_id = np.floor((xx * 16.0) % 16.0)
        gore_tint = 0.032 * np.sin(gore_id * 2.15 + 0.4)
        # Delicate narrow French-felled longitudinal stitch seam (warm taupe-gold, NEVER harsh black!)
        gore_u = (xx * 16.0) % 1.0
        gore_dist = np.minimum(gore_u, 1.0 - gore_u)
        gore_seam = np.exp(-((gore_dist * 68.0) ** 2))
        # Tiny stitch dashes alongside the felled seam
        stitch = _smoothstep(0.35, 0.85, np.sin(yy * math.pi * 260.0)) * np.exp(-(((gore_dist - 0.022) * 140.0) ** 2))
        # Ultra-faint circumferential canvas overlap band (very subtle, warm — zero checkerboard!)
        ring_v = (yy * 3.0) % 1.0
        ring_dist = np.minimum(ring_v, 1.0 - ring_v)
        ring_seam = np.exp(-((ring_dist * 85.0) ** 2)) * 0.28

        h = 0.50 + 0.08 * weave + 0.06 * n_weather + 0.14 * gore_seam + 0.05 * stitch + 0.05 * ring_seam
        # Warm antique sunlit champagne / ivory oiled linen palette
        base_t = np.clip(n_patina * 0.62 + n_weather * 0.24 + weave * 0.14 + gore_tint, 0.0, 1.0)
        rgb = _lerp_rgb((0.79, 0.72, 0.58), (0.94, 0.89, 0.78), base_t)
        # Subtle warm tea-aged seam shading (gentle, NEVER dark graph paper)
        rgb = _lerp_rgb(rgb, (0.64, 0.56, 0.43), np.clip(gore_seam * 0.24 + ring_seam * 0.14, 0.0, 0.30))
        rgb = _lerp_rgb(rgb, (0.58, 0.49, 0.36), stitch * 0.18)
        normal = height_to_normal(h, 1.85)
        ao = np.clip(0.96 - 0.07 * gore_seam - 0.03 * ring_seam - 0.04 * (1.0 - n_patina), 0.78, 1.0)
        rough = np.clip(0.58 + 0.14 * weave + 0.10 * (1.0 - n_patina) - 0.06 * gore_seam, 0.44, 0.84)
        metal = np.zeros_like(rough)

    elif kind == "woven_carbon":
        # Crisp 2x2 twill carbon fiber weave
        gx = (xx * 44.0) % 4.0
        gy = (yy * 44.0) % 4.0
        diag = (gx + gy) % 4.0
        warp = (diag < 2.0).astype(np.float32)
        sub_x = np.sin(gx * math.pi * 0.5) ** 2
        sub_y = np.sin(gy * math.pi * 0.5) ** 2
        h = warp * (0.4 + 0.6 * sub_x) + (1.0 - warp) * (0.2 + 0.6 * sub_y)
        rgb = _lerp_rgb((0.045, 0.052, 0.062), (0.14, 0.155, 0.175), h)
        normal = height_to_normal(h, 2.6)
        ao = np.clip(0.75 + 0.25 * h, 0.6, 1.0)
        rough = np.clip(0.18 + 0.16 * (1.0 - h), 0.12, 0.38)
        metal = np.full_like(rough, 0.22)

    elif kind == "volcanic_armor_ochre":
        n1 = fbm_tileable(res, 5, 5, 0.55, seed=151)
        soot = fbm_tileable(res, 3, 4, 0.55, seed=152)
        px = np.exp(-(((xx * 3.0) % 1.0 - 0.5) * 76.0) ** 2)
        py = np.exp(-(((yy * 3.0) % 1.0 - 0.5) * 76.0) ** 2)
        seam = np.maximum(px, py)
        rx = ((xx * 18.0) % 1.0) - 0.5
        ry = ((yy * 18.0) % 1.0) - 0.5
        riv = _smoothstep(0.15, 0.06, np.sqrt(rx * rx + ry * ry)) * _smoothstep(0.10, 0.02, np.minimum(np.abs(((xx * 3.0) % 1.0) - 0.5), np.abs(((yy * 3.0) % 1.0) - 0.5)) - 0.03)
        h = 0.55 + 0.14 * n1 - 0.24 * seam + 0.18 * riv
        ochre = _lerp_rgb((0.72, 0.27, 0.06), (0.92, 0.45, 0.12), n1)
        rgb = _lerp_rgb(ochre, (0.16, 0.14, 0.13), _smoothstep(0.60, 0.84, soot) * 0.46)
        rgb = _lerp_rgb(rgb, (0.18, 0.10, 0.05), seam * 0.42)
        rgb = _lerp_rgb(rgb, (0.58, 0.56, 0.54), riv * 0.65)
        normal = height_to_normal(h, 3.2)
        ao = np.clip(0.94 - 0.22 * seam, 0.55, 1.0)
        rough = np.clip(0.36 + 0.28 * soot + 0.14 * seam - 0.12 * riv, 0.22, 0.80)
        metal = np.clip(0.30 + 0.48 * riv, 0.18, 0.85)

    elif kind == "gunmetal_titanium":
        brush = fbm_tileable(res, 8, 4, 0.52, seed=161, scale_x=3.5, scale_y=0.5)
        wear = fbm_tileable(res, 5, 4, 0.55, seed=162)
        seam = np.maximum(
            np.exp(-(((xx * 3.0) % 1.0 - 0.5) * 48.0) ** 2),
            np.exp(-(((yy * 3.0) % 1.0 - 0.5) * 48.0) ** 2),
        )
        h = 0.55 + 0.12 * brush - 0.38 * seam
        rgb = _lerp_rgb((0.13, 0.145, 0.165), (0.28, 0.30, 0.33), 0.55 * brush + 0.45 * wear)
        rgb = _lerp_rgb(rgb, (0.05, 0.055, 0.06), seam * 0.85)
        normal = height_to_normal(h, 3.6)
        ao = np.clip(0.90 - 0.40 * seam, 0.45, 1.0)
        rough = np.clip(0.28 + 0.22 * wear + 0.25 * seam, 0.18, 0.72)
        metal = np.clip(0.88 - 0.25 * seam, 0.55, 0.96)

    elif kind == "tps_heatshield_tiles":
        # Staggered ceramic brick aerospace TPS heatshield tiles + plasma scorching
        rows = 14.0
        cols = 10.0
        ry = yy * rows
        row_id = np.floor(ry)
        rx = xx * cols + 0.5 * (row_id % 2)
        fx = rx % 1.0
        fy = ry % 1.0
        grout = np.maximum(
            np.exp(-((np.minimum(fx, 1.0 - fx)) * 28.0) ** 2),
            np.exp(-((np.minimum(fy, 1.0 - fy)) * 28.0) ** 2),
        )
        tile_hash = np.sin(np.floor(rx) * 12.9898 + row_id * 78.233) * 43758.5453
        tile_var = tile_hash - np.floor(tile_hash)
        scorch = fbm_tileable(res, 4, 4, 0.55, seed=171)
        h = 0.65 + 0.10 * tile_var - 0.52 * grout + 0.08 * scorch
        rgb = _lerp_rgb((0.055, 0.058, 0.066), (0.145, 0.14, 0.148), 0.55 * tile_var + 0.45 * scorch)
        # Subtle warm reentry plasma burn tint
        rgb = _lerp_rgb(rgb, (0.22, 0.14, 0.09), _smoothstep(0.62, 0.88, scorch) * 0.45)
        rgb = _lerp_rgb(rgb, (0.02, 0.02, 0.025), grout * 0.9)
        normal = height_to_normal(h, 4.6)
        ao = np.clip(0.92 - 0.50 * grout, 0.35, 1.0)
        rough = np.clip(0.62 + 0.22 * scorch + 0.14 * grout, 0.48, 0.92)
        metal = np.full_like(rough, 0.14)

    elif kind == "deep_sea_ochre":
        # Authentic weathered deep-sea syntactic-foam submersible paint (ZERO bathroom-tile grid!)
        n1 = fbm_tileable(res, 5, 5, 0.54, seed=181)
        scuff = fbm_tileable(res, 11, 4, 0.56, seed=183, scale_x=1.8, scale_y=0.6)
        salt = fbm_tileable(res, 7, 4, 0.55, seed=182, scale_x=0.65, scale_y=2.2)
        # Subtle weathered marine paint panel variation & scattered flush rivets (NOT a repeating dark square grid!)
        plate_v = fbm_tileable(res, 3, 3, 0.45, seed=184)
        riv_x = ((xx * 16.0) % 1.0) - 0.5
        riv_y = ((yy * 8.0) % 1.0) - 0.5
        riv_band = np.exp(-(((yy * 2.0) % 1.0 - 0.5) * 26.0) ** 2)
        riv = _smoothstep(0.14, 0.05, np.sqrt(riv_x * riv_x + riv_y * riv_y)) * riv_band
        chipped = _smoothstep(0.73, 0.86, scuff)
        h = 0.54 + 0.14 * n1 + 0.10 * scuff + 0.14 * riv - 0.12 * chipped
        # Deep industrial Alvin/Triton submersible safety ochre with marine salt & scuffing patina
        rgb = _lerp_rgb((0.68, 0.45, 0.05), (0.90, 0.67, 0.11), np.clip(0.55 * n1 + 0.45 * plate_v, 0.0, 1.0))
        # Subtle marine algae/grime streaks & sea-salt mineral bloom
        rgb = _lerp_rgb(rgb, (0.28, 0.30, 0.24), _smoothstep(0.62, 0.84, salt) * 0.28)
        rgb = _lerp_rgb(rgb, (0.18, 0.19, 0.21), chipped * 0.52)
        rgb = _lerp_rgb(rgb, (0.56, 0.54, 0.50), riv * 0.55)
        normal = height_to_normal(h, 2.4)
        ao = np.clip(0.92 - 0.14 * chipped - 0.10 * (1.0 - n1), 0.58, 1.0)
        rough = np.clip(0.28 + 0.30 * salt + 0.26 * chipped - 0.08 * riv, 0.18, 0.78)
        metal = np.clip(0.16 + 0.58 * chipped + 0.50 * riv, 0.12, 0.82)

    elif kind == "piano_obsidian_lacquer":
        n1 = fbm_tileable(res, 4, 3, 0.5, seed=191)
        rgb = _lerp_rgb((0.015, 0.016, 0.020), (0.032, 0.034, 0.042), n1)
        normal = height_to_normal(n1, 0.25)
        ao = np.ones_like(n1)
        rough = np.clip(0.055 + 0.035 * n1, 0.04, 0.11)
        metal = np.full_like(rough, 0.08)

    elif kind == "spruce_soundboard":
        grain = fbm_tileable(res, 10, 4, 0.5, seed=201, scale_x=0.35, scale_y=6.0)
        lines = 0.5 + 0.5 * np.sin(yy * math.pi * 92.0 + grain * 4.0)
        h = 0.5 + 0.2 * lines + 0.15 * grain
        rgb = _lerp_rgb((0.58, 0.38, 0.17), (0.82, 0.62, 0.34), 0.6 * grain + 0.4 * lines)
        normal = height_to_normal(h, 1.4)
        ao = np.ones_like(h)
        rough = np.clip(0.28 + 0.12 * (1.0 - lines), 0.20, 0.44)
        metal = np.zeros_like(rough)

    elif kind == "vermilion_lacquer_wood":
        grain = fbm_tileable(res, 6, 5, 0.55, seed=211, scale_x=2.8, scale_y=0.4)
        wear = fbm_tileable(res, 4, 4, 0.55, seed=212)
        peel = _smoothstep(0.67, 0.80, wear)
        h = 0.6 + 0.20 * grain - 0.18 * peel
        lacq = _lerp_rgb((0.56, 0.075, 0.035), (0.78, 0.135, 0.055), grain)
        bare = _lerp_rgb((0.26, 0.18, 0.12), (0.38, 0.28, 0.19), grain)
        rgb = _lerp_rgb(lacq, bare, peel * 0.65)
        normal = height_to_normal(h, 3.2)
        ao = np.clip(0.84 + 0.16 * grain - 0.14 * peel, 0.55, 1.0)
        rough = np.clip(0.34 + 0.38 * peel + 0.12 * (1.0 - grain), 0.26, 0.86)
        metal = np.full_like(rough, 0.04)

    elif kind == "travertine_gold":
        vein = fbm_tileable(res, 4, 5, 0.55, seed=221, scale_x=0.6, scale_y=2.2)
        pores = fbm_tileable(res, 20, 3, 0.5, seed=222, scale_x=1.5, scale_y=0.5)
        pit = _smoothstep(0.72, 0.85, pores)
        h = 0.62 + 0.18 * vein - 0.38 * pit
        rgb = _lerp_rgb((0.64, 0.57, 0.46), (0.86, 0.80, 0.69), vein)
        rgb = _lerp_rgb(rgb, (0.36, 0.31, 0.24), pit * 0.72)
        normal = height_to_normal(h, 3.5)
        ao = np.clip(0.90 - 0.38 * pit, 0.45, 1.0)
        rough = np.clip(0.56 + 0.28 * pit + 0.10 * (1.0 - vein), 0.42, 0.90)
        metal = np.zeros_like(rough)

    elif kind == "rusted_gantry_steel":
        n1 = fbm_tileable(res, 5, 5, 0.56, seed=231)
        rust = fbm_tileable(res, 4, 4, 0.58, seed=232, scale_x=1.2, scale_y=0.7)
        seam = np.maximum(
            np.exp(-(((xx * 4.0) % 1.0 - 0.5) * 44.0) ** 2),
            np.exp(-(((yy * 4.0) % 1.0 - 0.5) * 44.0) ** 2),
        )
        rust_m = _smoothstep(0.50, 0.70, rust)
        h = 0.58 + 0.15 * n1 + 0.14 * rust_m - 0.40 * seam
        paint = _lerp_rgb((0.20, 0.24, 0.28), (0.34, 0.38, 0.42), n1)
        oxide = _lerp_rgb((0.28, 0.11, 0.05), (0.46, 0.19, 0.07), n1)
        rgb = _lerp_rgb(paint, oxide, rust_m * 0.82)
        rgb = _lerp_rgb(rgb, (0.06, 0.06, 0.07), seam * 0.88)
        normal = height_to_normal(h, 4.4)
        ao = np.clip(0.88 - 0.40 * seam, 0.42, 1.0)
        rough = np.clip(0.42 + 0.38 * rust_m + 0.15 * seam, 0.30, 0.92)
        metal = np.clip(0.76 - 0.52 * rust_m, 0.15, 0.85)

    elif kind == "verdigris_copper":
        n1 = fbm_tileable(res, 5, 5, 0.55, seed=241)
        pat = fbm_tileable(res, 4, 4, 0.55, seed=242, scale_x=1.4, scale_y=0.6)
        rib = np.exp(-(((xx * 8.0) % 1.0 - 0.5) * 32.0) ** 2)
        h = 0.55 + 0.16 * n1 + 0.32 * rib
        bronze = _lerp_rgb((0.20, 0.14, 0.09), (0.42, 0.28, 0.16), n1)
        verd = _lerp_rgb((0.16, 0.44, 0.37), (0.34, 0.64, 0.54), n1)
        m_v = _smoothstep(0.36, 0.66, pat)
        rgb = _lerp_rgb(bronze, verd, m_v)
        normal = height_to_normal(h, 3.8)
        ao = np.clip(0.88 - 0.22 * rib, 0.52, 1.0)
        rough = np.clip(0.32 + 0.44 * m_v, 0.24, 0.82)
        metal = np.clip(0.84 - 0.54 * m_v, 0.22, 0.90)

    elif kind == "lighthouse_masonry":
        # Fine salt-weathered coastal ashlar granite coursework (~3x finer blocks — ZERO oversized cartoon bricks!)
        rows = 24.0
        cols = 12.0
        ry = yy * rows
        row_id = np.floor(ry)
        rx = xx * cols + 0.5 * (row_id % 2)
        fx = rx % 1.0
        fy = ry % 1.0
        mortar = np.maximum(
            np.exp(-((np.minimum(fx, 1.0 - fx)) * 34.0) ** 2),
            np.exp(-((np.minimum(fy, 1.0 - fy)) * 28.0) ** 2),
        )
        n1 = fbm_tileable(res, 10, 5, 0.56, seed=251)
        macro_stain = fbm_tileable(res, 4, 4, 0.55, seed=253, scale_x=0.7, scale_y=2.2)
        moss = _smoothstep(0.58, 0.78, fbm_tileable(res, 5, 4, 0.55, seed=252))
        block_v = np.sin(np.floor(rx) * 19.3 + row_id * 41.7) * 0.11
        h = 0.60 + 0.22 * n1 - 0.34 * mortar
        stone = _lerp_rgb((0.20, 0.22, 0.24), (0.44, 0.45, 0.43), np.clip(0.60 * n1 + 0.40 * macro_stain + block_v, 0.0, 1.0))
        rgb = _lerp_rgb(stone, (0.11, 0.19, 0.09), moss * 0.52)
        rgb = _lerp_rgb(rgb, (0.12, 0.13, 0.13), mortar * 0.65)
        normal = height_to_normal(h, 3.8)
        ao = np.clip(0.92 - 0.34 * mortar - 0.12 * (1.0 - macro_stain), 0.42, 1.0)
        rough = np.clip(0.74 + 0.18 * mortar - 0.08 * n1, 0.58, 0.96)
        metal = np.zeros_like(rough)

    elif kind == "volcanic_basalt":
        # Authentic deep dark obsidian-basalt volcanic cliff rock (zero cartoon outline grids!)
        n1 = fbm_tileable(res, 4, 5, 0.56, seed=262, scale_x=0.65, scale_y=2.4)
        n2 = fbm_tileable(res, 14, 4, 0.54, seed=263)
        strata = 0.5 + 0.5 * np.sin(yy * math.pi * 14.0 + n1 * 3.5)
        h = 0.45 * n1 + 0.35 * n2 + 0.20 * strata
        rgb = _lerp_rgb((0.032, 0.034, 0.040), (0.125, 0.120, 0.128), 0.55 * n1 + 0.45 * n2)
        rgb = _lerp_rgb(rgb, (0.068, 0.062, 0.058), strata * 0.25)
        normal = height_to_normal(h, 4.2)
        ao = np.clip(0.68 + 0.32 * h, 0.45, 1.0)
        rough = np.clip(0.42 + 0.38 * n2, 0.28, 0.86)
        metal = np.full_like(rough, 0.06)

    elif kind == "engraved_astrolabe_bronze":
        # Museum-grade Renaissance engraved astronomical bronze (pure metal, verdigris crevices, crisp degree ticks — ZERO wood grain!)
        patina = fbm_tileable(res, 5, 5, 0.55, seed=301)
        micro = fbm_tileable(res, 24, 3, 0.50, seed=302)
        # Stepped astronomical degree ticks along circumference (u): 1-deg fine, 5-deg medium, 10-deg major!
        deg_1 = _smoothstep(0.84, 0.94, np.cos(xx * math.pi * 180.0)) * _smoothstep(0.14, 0.18, yy) * _smoothstep(0.32, 0.28, yy)
        deg_5 = _smoothstep(0.90, 0.97, np.cos(xx * math.pi * 36.0)) * _smoothstep(0.14, 0.18, yy) * _smoothstep(0.46, 0.42, yy)
        deg_10 = _smoothstep(0.93, 0.985, np.cos(xx * math.pi * 18.0)) * _smoothstep(0.14, 0.18, yy) * _smoothstep(0.62, 0.58, yy)
        # Dual outer engraved framing border channels & zodiac diamond dividers
        rail = (
            np.exp(-((np.abs(yy - 0.14)) * 95.0) ** 2)
            + np.exp(-((np.abs(yy - 0.86)) * 95.0) ** 2)
            + np.exp(-((np.abs(yy - 0.64)) * 110.0) ** 2) * 0.65
        )
        # Engraved celestial cross-ticks in upper band (0.66..0.84)
        zodiac = _smoothstep(0.92, 0.98, np.cos(xx * math.pi * 24.0)) * _smoothstep(0.66, 0.70, yy) * _smoothstep(0.84, 0.80, yy)
        engrave = np.clip(np.maximum.reduce([deg_1 * 0.75, deg_5 * 0.92, deg_10, rail * 0.95, zodiac * 0.88]), 0.0, 1.0)
        # Edge polish wear near band borders (yy near 0 or 1)
        edge_wear = _smoothstep(0.16, 0.03, np.minimum(yy, 1.0 - yy))
        h = 0.60 + 0.08 * micro + 0.06 * patina - 0.48 * engrave
        # Rich dark antique bronze -> warm polished gold-bronze edges
        bronze = _lerp_rgb((0.44, 0.31, 0.12), (0.86, 0.68, 0.30), np.clip(0.48 + 0.32 * patina + 0.35 * edge_wear, 0.0, 1.0))
        # Subtle oxidized verdigris/dark bronze patina strictly tucked inside engraved grooves!
        crevice_col = _lerp_rgb((0.12, 0.11, 0.06), (0.14, 0.32, 0.24), _smoothstep(0.35, 0.72, patina))
        rgb = _lerp_rgb(bronze, crevice_col, engrave * 0.88)
        normal = height_to_normal(h, 4.2)
        ao = np.clip(0.92 - 0.44 * engrave - 0.08 * (1.0 - patina), 0.38, 1.0)
        rough = np.clip(0.24 + 0.14 * (1.0 - patina) + 0.30 * engrave - 0.08 * edge_wear, 0.16, 0.62)
        metal = np.clip(0.98 - 0.38 * engrave, 0.58, 1.0)

    elif kind == "celestial_planet_globe":
        # Antique lapis-lazuli & inlaid-gold cartographic terrestrial/celestial globe!
        cont = fbm_tileable(res, 3, 5, 0.56, seed=311)
        detail = fbm_tileable(res, 12, 3, 0.52, seed=312)
        land = _smoothstep(0.50, 0.56, cont)
        # Gilded brass latitude & longitude graticule lines
        lon = np.exp(-(((xx * 12.0) % 1.0 - 0.5) * 65.0) ** 2)
        lat = np.exp(-(((yy * 6.0) % 1.0 - 0.5) * 65.0) ** 2)
        grat = np.clip(np.maximum(lon, lat), 0.0, 1.0)
        ocean = _lerp_rgb((0.035, 0.10, 0.28), (0.09, 0.24, 0.48), detail)
        terra = _lerp_rgb((0.36, 0.31, 0.19), (0.68, 0.56, 0.30), detail)
        rgb = _lerp_rgb(ocean, terra, land)
        rgb = _lerp_rgb(rgb, (0.90, 0.74, 0.34), grat * 0.85)
        h = 0.50 + 0.22 * land + 0.15 * detail + 0.14 * grat
        normal = height_to_normal(h, 2.4)
        ao = np.clip(0.86 + 0.14 * land, 0.70, 1.0)
        rough = np.clip(0.22 + 0.22 * land - 0.08 * grat, 0.14, 0.48)
        metal = np.clip(0.12 + 0.82 * grat + 0.15 * land, 0.08, 0.96)

    elif kind == "celestial_agate_orb":
        # Banded Saturnian marble-agate astronomical planet orb!
        swirl = fbm_tileable(res, 4, 4, 0.55, seed=321)
        bands = 0.5 + 0.5 * np.sin((yy * 9.0 + swirl * 1.4) * math.pi)
        fine = fbm_tileable(res, 14, 3, 0.5, seed=322)
        rgb = _lerp_rgb((0.36, 0.22, 0.11), (0.86, 0.72, 0.48), 0.72 * bands + 0.28 * fine)
        rgb = _lerp_rgb(rgb, (0.66, 0.34, 0.16), _smoothstep(0.65, 0.88, swirl) * 0.45)
        h = 0.5 + 0.18 * bands + 0.12 * fine
        normal = height_to_normal(h, 1.8)
        ao = np.ones_like(h)
        rough = np.clip(0.18 + 0.14 * (1.0 - bands), 0.12, 0.36)
        metal = np.full_like(rough, 0.10)

    elif kind == "veined_marble":
        # Classical Carrara / museum sanctuary veined marble
        w = fbm_tileable(res, 4, 5, 0.55, seed=271)
        v_coord = np.sin((xx * 3.0 + yy * 2.0 + w * 2.8) * math.pi)
        vein = np.exp(-((np.abs(v_coord)) * 9.0) ** 2)
        n2 = fbm_tileable(res, 14, 3, 0.5, seed=272)
        h = 0.65 + 0.14 * n2 - 0.16 * vein
        rgb = _lerp_rgb((0.76, 0.75, 0.72), (0.93, 0.92, 0.89), n2)
        rgb = _lerp_rgb(rgb, (0.36, 0.38, 0.42), vein * 0.52)
        normal = height_to_normal(h, 1.8)
        ao = np.clip(0.92 - 0.16 * vein, 0.65, 1.0)
        rough = np.clip(0.24 + 0.22 * vein + 0.10 * (1.0 - n2), 0.16, 0.58)
        metal = np.zeros_like(rough)

    elif kind == "gold_flake_harp":
        # Authentic Steinway bronzed cast-iron metallic gold-flake lacquer
        cast_p = fbm_tileable(res, 10, 4, 0.55, seed=281)
        flakes = fbm_tileable(res, 48, 2, 0.60, seed=282)
        sparkle = _smoothstep(0.55, 0.85, flakes)
        h = 0.5 + 0.22 * cast_p + 0.18 * flakes
        rgb = _lerp_rgb((0.54, 0.39, 0.14), (0.86, 0.68, 0.28), 0.55 * cast_p + 0.45 * flakes)
        rgb = _lerp_rgb(rgb, (0.98, 0.86, 0.48), sparkle * 0.45)
        normal = height_to_normal(h, 2.2)
        ao = np.clip(0.84 + 0.16 * cast_p, 0.65, 1.0)
        rough = np.clip(0.26 + 0.16 * (1.0 - sparkle), 0.16, 0.46)
        metal = np.clip(0.86 + 0.12 * sparkle, 0.78, 0.98)

    elif kind == "chesterfield_leather":
        # Supple pebbled black full-grain Chesterfield calfskin leather
        f1, edge = worley_tileable(res, 22, seed=291)
        crease = fbm_tileable(res, 6, 4, 0.54, seed=292)
        pebble = 1.0 - f1
        h = 0.55 + 0.30 * pebble + 0.15 * crease
        rgb = _lerp_rgb((0.022, 0.020, 0.024), (0.068, 0.064, 0.072), 0.5 * pebble + 0.5 * crease)
        normal = height_to_normal(h, 2.4)
        ao = np.clip(0.76 + 0.24 * pebble, 0.58, 1.0)
        rough = np.clip(0.30 + 0.24 * (1.0 - pebble) + 0.10 * (1.0 - crease), 0.22, 0.62)
        metal = np.full_like(rough, 0.03)

    elif kind == "racing_carbon_twill":
        # High-frequency fine aerospace 2x2 diagonal twill carbon fiber + wet spray micro-streaks!
        gx = (xx * 160.0) % 4.0
        gy = (yy * 160.0) % 4.0
        diag = (gx + gy) % 4.0
        warp = (diag < 2.0).astype(np.float32)
        sx = np.sin(gx * math.pi * 0.5) ** 2
        sy = np.sin(gy * math.pi * 0.5) ** 2
        weave = warp * (0.35 + 0.65 * sx) + (1.0 - warp) * (0.20 + 0.65 * sy)
        streaks = fbm_tileable(res, 6, 4, 0.54, seed=331, scale_x=3.5, scale_y=0.45)
        h = 0.65 * weave + 0.35 * streaks
        rgb = _lerp_rgb((0.032, 0.038, 0.048), (0.115, 0.128, 0.148), 0.78 * weave + 0.22 * streaks)
        normal = height_to_normal(h, 1.55)
        ao = np.clip(0.84 + 0.16 * weave, 0.72, 1.0)
        rough = np.clip(0.12 + 0.14 * (1.0 - weave) + 0.10 * streaks, 0.08, 0.34)
        metal = np.full_like(rough, 0.26)

    elif kind == "racing_wingsail_cloth":
        # Modern America's Cup 3Di laminated composite racing sail (curved load-path fibers — ZERO graph-paper grid!)
        n1 = fbm_tileable(res, 5, 4, 0.52, seed=341)
        arc1 = 0.5 + 0.5 * np.sin((xx * 22.0 + (yy ** 1.3) * 14.0) * math.pi)
        arc2 = 0.5 + 0.5 * np.sin((xx * 22.0 - ((1.0 - yy) ** 1.3) * 12.0) * math.pi)
        fibers = np.maximum(arc1 ** 8, arc2 ** 8)
        batten = np.exp(-(((yy * 7.0) % 1.0 - 0.5) * 42.0) ** 2)
        h = 0.50 + 0.12 * n1 + 0.18 * fibers + 0.24 * batten
        rgb = _lerp_rgb((0.72, 0.76, 0.80), (0.91, 0.94, 0.96), 0.60 * n1 + 0.40 * (1.0 - fibers * 0.22))
        rgb = _lerp_rgb(rgb, (0.34, 0.39, 0.44), fibers * 0.24 + batten * 0.18)
        normal = height_to_normal(h, 2.2)
        ao = np.clip(0.92 - 0.10 * batten, 0.75, 1.0)
        rough = np.clip(0.32 + 0.16 * n1 - 0.08 * fibers, 0.22, 0.52)
        metal = np.clip(0.10 + 0.18 * fibers, 0.06, 0.32)

    else:
        raise ValueError(f"Unknown PBR texture preset: {kind}")

    albedo = np.concatenate([np.clip(rgb, 0.0, 1.0), alpha[..., None]], axis=-1).astype(np.float32)
    orm = np.stack([np.clip(ao, 0.0, 1.0), np.clip(rough, 0.04, 1.0), np.clip(metal, 0.0, 1.0)], axis=-1).astype(np.float32)
    return {
        "albedo": albedo,
        "normal": normal.astype(np.float32),
        "orm": orm,
        "has_alpha": has_alpha,
    }


def _np_to_blender_image(name, arr, is_non_color=False, save_path=None):
    """Create a packed Blender Image from (H, W, 3|4) float32 array in [0,1]."""
    if name in bpy.data.images:
        return bpy.data.images[name]
    h, w, c = arr.shape
    if c == 3:
        rgba = np.concatenate([arr, np.ones((h, w, 1), dtype=np.float32)], axis=-1)
    else:
        rgba = arr
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=(c == 4))
    if is_non_color:
        img.colorspace_settings.name = "Non-Color"
    else:
        img.colorspace_settings.name = "sRGB"
    img.pixels.foreach_set(np.ascontiguousarray(rgba, dtype=np.float32).ravel())
    img.update()
    if save_path:
        os.makedirs(os.path.dirname(save_path), exist_ok=True)
        img.filepath_raw = save_path
        ext = os.path.splitext(save_path)[1].lower()
        if ext == ".webp":
            img.file_format = "WEBP"
        elif ext in (".jpg", ".jpeg"):
            img.file_format = "JPEG"
        else:
            img.file_format = "PNG"
        img.save()
    img.pack()
    return img


def ensure_gltf_material_output_group():
    """Create the official Blender glTF 2.0 'glTF Material Output' node group for ORM Occlusion."""
    gname = "glTF Material Output"
    if gname in bpy.data.node_groups:
        return bpy.data.node_groups[gname]
    ng = bpy.data.node_groups.new(gname, "ShaderNodeTree")
    ng.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    ng.nodes.new("NodeGroupInput")
    return ng


def create_pbr_material(
    name,
    preset=None,
    tex_res=512,
    save_tex=True,
    base_color=(0.7, 0.7, 0.7, 1.0),
    tint=None,
    metallic=0.0,
    roughness=0.5,
    normal_strength=1.0,
    coat_weight=0.0,
    coat_roughness=0.08,
    emission_color=None,
    emission_strength=0.0,
    alpha=1.0,
    alpha_mask=False,
    alpha_cutoff=0.45,
    double_sided=False,
    uv_scale=(1.0, 1.0),
):
    """
    Create a glTF 2.0 clean Principled BSDF material with optional procedural
    Albedo + Normal + ORM (Occlusion/Roughness/Metallic) textures embedded cleanly.
    """
    if name in bpy.data.materials:
        return bpy.data.materials[name]

    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = not double_sided
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf is None:
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")

    if preset is not None:
        maps = generate_pbr_maps(preset, res=tex_res)
        alb_arr = maps["albedo"]
        if tint is not None:
            alb_arr = alb_arr.copy()
            alb_arr[..., 0] = np.clip(alb_arr[..., 0] * tint[0], 0.0, 1.0)
            alb_arr[..., 1] = np.clip(alb_arr[..., 1] * tint[1], 0.0, 1.0)
            alb_arr[..., 2] = np.clip(alb_arr[..., 2] * tint[2], 0.0, 1.0)

        tag = f"{preset}_{name}" if tint is not None else preset
        alb_path = os.path.join(CRAFT_TEX_DIR, f"{preset}_albedo.webp") if (save_tex and tint is None) else None
        nrm_path = os.path.join(CRAFT_TEX_DIR, f"{preset}_normal.webp") if (save_tex and tint is None) else None
        orm_path = os.path.join(CRAFT_TEX_DIR, f"{preset}_orm.webp") if (save_tex and tint is None) else None

        img_alb = _np_to_blender_image(f"img_{tag}_alb", alb_arr, is_non_color=False, save_path=alb_path)
        img_nrm = _np_to_blender_image(f"img_{preset}_nrm", maps["normal"], is_non_color=True, save_path=nrm_path)
        img_orm = _np_to_blender_image(f"img_{preset}_orm", maps["orm"], is_non_color=True, save_path=orm_path)

        # Optional UV scale mapping node
        vec_out = None
        if uv_scale != (1.0, 1.0):
            tc = nt.nodes.new("ShaderNodeTexCoord")
            mp = nt.nodes.new("ShaderNodeMapping")
            mp.inputs["Scale"].default_value = (uv_scale[0], uv_scale[1], 1.0)
            nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])
            vec_out = mp.outputs["Vector"]

        # Albedo
        t_alb = nt.nodes.new("ShaderNodeTexImage")
        t_alb.image = img_alb
        if vec_out:
            nt.links.new(vec_out, t_alb.inputs["Vector"])
        nt.links.new(t_alb.outputs["Color"], bsdf.inputs["Base Color"])

        # Alpha mask / cutout
        if alpha_mask or maps["has_alpha"]:
            math_gt = nt.nodes.new("ShaderNodeMath")
            math_gt.operation = "GREATER_THAN"
            math_gt.inputs[1].default_value = alpha_cutoff
            nt.links.new(t_alb.outputs["Alpha"], math_gt.inputs[0])
            nt.links.new(math_gt.outputs["Value"], bsdf.inputs["Alpha"])
            mat.use_backface_culling = False

        # ORM (R=AO, G=Roughness, B=Metallic)
        t_orm = nt.nodes.new("ShaderNodeTexImage")
        t_orm.image = img_orm
        if vec_out:
            nt.links.new(vec_out, t_orm.inputs["Vector"])
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(t_orm.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
        nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

        # Hook Occlusion channel to glTF Material Output so glTF shares the ORM texture!
        gltf_grp = nt.nodes.new("ShaderNodeGroup")
        gltf_grp.node_tree = ensure_gltf_material_output_group()
        nt.links.new(sep.outputs["Red"], gltf_grp.inputs["Occlusion"])

        # Normal Map
        t_nrm = nt.nodes.new("ShaderNodeTexImage")
        t_nrm.image = img_nrm
        if vec_out:
            nt.links.new(vec_out, t_nrm.inputs["Vector"])
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = normal_strength
        nt.links.new(t_nrm.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    else:
        bsdf.inputs["Base Color"].default_value = base_color
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if alpha < 0.999:
            bsdf.inputs["Alpha"].default_value = alpha

    if coat_weight > 0.001 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness

    if emission_color is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = (*emission_color[:3], 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    return mat


# ==============================================================================
# FAST BVH RAYTRACED VERTEX AMBIENT OCCLUSION BAKER
# ==============================================================================
def _fibonacci_hemisphere(n):
    dirs = []
    golden = math.pi * (3.0 - math.sqrt(5.0))
    for i in range(n):
        z = (i + 0.5) / n  # [0..1] upper hemisphere
        r = math.sqrt(max(0.0, 1.0 - z * z))
        theta = golden * i
        dirs.append(Vector((math.cos(theta) * r, math.sin(theta) * r, z)))
    return dirs


def bake_vertex_ao(objs, samples=14, radius=None, dark_floor=0.52, height_grad=0.14):
    """
    Cast fast C++ BVHTree hemisphere rays from every vertex across all objects
    in the asset to bake authentic sculptural Ambient Occlusion + subtle grounded
    height gradient into `COLOR_0` (`Col` BYTE_COLOR corner attribute).
    """
    mesh_objs = [o for o in objs if o.type == "MESH" and len(o.data.polygons) > 0]
    if not mesh_objs:
        return

    # Compute combined world bbox for automatic AO ray radius & ground gradient
    bmin = Vector((1e9, 1e9, 1e9))
    bmax = Vector((-1e9, -1e9, -1e9))
    all_verts = []
    all_polys = []
    v_offset = 0
    for o in mesh_objs:
        mw = o.matrix_world
        me = o.data
        for v in me.vertices:
            wp = mw @ v.co
            all_verts.append(wp)
            for k in range(3):
                if wp[k] < bmin[k]:
                    bmin[k] = wp[k]
                if wp[k] > bmax[k]:
                    bmax[k] = wp[k]
        for p in me.polygons:
            verts_idx = [vi + v_offset for vi in p.vertices]
            if len(verts_idx) == 3:
                all_polys.append(tuple(verts_idx))
            elif len(verts_idx) >= 4:
                for t in range(1, len(verts_idx) - 1):
                    all_polys.append((verts_idx[0], verts_idx[t], verts_idx[t + 1]))
        v_offset += len(me.vertices)

    diag = max(0.25, (bmax - bmin).length)
    z_span = max(0.1, bmax.z - bmin.z)
    ao_rad = radius if radius is not None else max(0.18, min(diag * 0.28, 3.2))
    eps = max(1e-4, diag * 0.0008)

    bvh = BVHTree.FromPolygons(all_verts, all_polys, all_triangles=True)
    hemi = _fibonacci_hemisphere(samples)

    for o in mesh_objs:
        me = o.data
        mw = o.matrix_world
        nrm_mat = mw.to_3x3().inverted_safe().transposed()

        n_verts = len(me.vertices)
        v_ao = np.ones(n_verts, dtype=np.float32)

        for vi, v in enumerate(me.vertices):
            wp = mw @ v.co
            wn = (nrm_mat @ v.normal).normalized()
            if wn.length < 0.5:
                wn = Vector((0.0, 0.0, 1.0))

            # Build tangent frame around wn
            up = Vector((0.0, 0.0, 1.0)) if abs(wn.z) < 0.92 else Vector((1.0, 0.0, 0.0))
            tx = up.cross(wn).normalized()
            ty = wn.cross(tx)

            origin = wp + wn * eps
            occ = 0.0
            for d in hemi:
                ray_dir = tx * d.x + ty * d.y + wn * d.z
                hit_loc, _, _, hit_dist = bvh.ray_cast(origin, ray_dir, ao_rad)
                if hit_loc is not None:
                    # Smooth distance falloff
                    occ += (1.0 - (hit_dist / ao_rad)) ** 1.35
            vis = 1.0 - (occ / samples)
            # Subtle upward sky bias + ground contact darkening
            h_norm = np.clip((wp.z - bmin.z) / z_span, 0.0, 1.0)
            g_mul = (1.0 - height_grad) + height_grad * (0.35 + 0.65 * math.sqrt(h_norm))
            ao_val = dark_floor + (1.0 - dark_floor) * vis
            v_ao[vi] = max(dark_floor * 0.85, min(1.0, ao_val * g_mul))

        # Write to BYTE_COLOR CORNER attribute (overwrite existing Col if present)
        if "Col" in me.color_attributes:
            me.color_attributes.remove(me.color_attributes["Col"])
        ca = me.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
        me.color_attributes.active_color = ca
        n_loops = len(me.loops)
        loop_v = np.empty(n_loops, dtype=np.int32)
        me.loops.foreach_get("vertex_index", loop_v)
        ao_l = v_ao[loop_v]
        # Slightly cool crevices, crisp neutral highlights
        cols = np.empty((n_loops, 4), dtype=np.float32)
        cols[:, 0] = ao_l * (0.97 + 0.03 * ao_l)
        cols[:, 1] = ao_l * (0.98 + 0.02 * ao_l)
        cols[:, 2] = ao_l
        cols[:, 3] = 1.0
        ca.data.foreach_set("color", cols.ravel())


# ==============================================================================
# BMESH SCULPTING & UV PROJECTION HELPERS
# ==============================================================================
def ensure_box_uvs(bm, scale=1.0):
    """Apply clean triplanar box-projected UVs to any faces missing explicit UVs."""
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * scale, co.y * scale
            elif ax >= ay and ax >= az:
                u, v = co.y * scale, co.z * scale
            else:
                u, v = co.x * scale, co.z * scale
            loop[uv_layer].uv = (u, v)


def add_beveled_box(bm, center, size, bevel_w=0.015, bevel_segs=2, mat_idx=0, rot_euler=(0, 0, 0)):
    sx, sy, sz = size
    m = (
        Matrix.Translation(Vector(center))
        @ Euler(rot_euler, "XYZ").to_matrix().to_4x4()
        @ Matrix.Diagonal((sx, sy, sz, 1.0))
    )
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    verts = res["verts"]
    vset = set(verts)
    faces = [f for f in bm.faces if all(v in vset for v in f.verts)]
    edges = [e for e in bm.edges if e.verts[0] in vset and e.verts[1] in vset]
    for f in faces:
        f.material_index = mat_idx
        f.smooth = True
    if bevel_w > 1e-5 and edges:
        bw = min(bevel_w, min(sx, sy, sz) * 0.35)
        bres = bmesh.ops.bevel(
            bm,
            geom=edges,
            offset=bw,
            segments=bevel_segs,
            profile=0.5,
            affect="EDGES",
            clamp_overlap=True,
        )
        for f in bres.get("faces", []):
            f.material_index = mat_idx
            f.smooth = True
    return verts


def add_cylinder(bm, p0, p1, r0, r1=None, segs=16, cap=True, mat_idx=0):
    if r1 is None:
        r1 = r0
    v0 = Vector(p0)
    v1 = Vector(p1)
    dv = v1 - v0
    length = dv.length
    if length < 1e-6:
        return []
    mid = (v0 + v1) * 0.5
    quat = Vector((0.0, 0.0, 1.0)).rotation_difference(dv.normalized())
    m = Matrix.Translation(mid) @ quat.to_matrix().to_4x4()
    res = bmesh.ops.create_cone(
        bm,
        cap_ends=cap,
        cap_tris=False,
        segments=segs,
        radius1=r0,
        radius2=r1,
        depth=length,
        matrix=m,
    )
    vset = set(res["verts"])
    for f in bm.faces:
        if all(v in vset for v in f.verts):
            f.material_index = mat_idx
            f.smooth = True
    return res["verts"]


def add_tube_along_curve(bm, points, radii, segs=10, cap_ends=True, mat_idx=0, uv_v_scale=1.0, twist=0.0):
    """Loft a smooth circular/tapered tube along 3D polyline points with proper UVs."""
    n_pts = len(points)
    if n_pts < 2:
        return []
    uv_layer = bm.loops.layers.uv.verify()
    rings = []
    cum_len = [0.0]
    for i in range(1, n_pts):
        cum_len.append(cum_len[-1] + (Vector(points[i]) - Vector(points[i - 1])).length)

    prev_n = None
    for i in range(n_pts):
        p = Vector(points[i])
        if i == 0:
            t = (Vector(points[1]) - p).normalized()
        elif i == n_pts - 1:
            t = (p - Vector(points[i - 1])).normalized()
        else:
            t = (Vector(points[i + 1]) - Vector(points[i - 1])).normalized()
        if t.length < 1e-6:
            t = Vector((0, 0, 1))
        if prev_n is None:
            ref = Vector((1, 0, 0)) if abs(t.x) < 0.85 else Vector((0, 1, 0))
            n = ref.cross(t).normalized()
        else:
            # Parallel transport frame to prevent twisting kinks
            n = (prev_n - t * prev_n.dot(t))
            if n.length < 1e-5:
                ref = Vector((1, 0, 0)) if abs(t.x) < 0.85 else Vector((0, 1, 0))
                n = ref.cross(t).normalized()
            else:
                n.normalize()
        prev_n = n
        b = t.cross(n).normalized()
        rad = radii[i] if isinstance(radii, (list, tuple)) else radii
        ring = []
        ang_off = twist * (i / max(1, n_pts - 1))
        for j in range(segs):
            ang = 2.0 * math.pi * j / segs + ang_off
            pt = p + (n * math.cos(ang) + b * math.sin(ang)) * rad
            ring.append(bm.verts.new(pt))
        rings.append(ring)

    created_faces = []
    for i in range(n_pts - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        v0_uv = cum_len[i] * uv_v_scale
        v1_uv = cum_len[i + 1] * uv_v_scale
        for j in range(segs):
            jn = (j + 1) % segs
            try:
                f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
                f.material_index = mat_idx
                f.smooth = True
                u0 = j / segs
                u1 = (j + 1) / segs
                uvs = [(u0, v0_uv), (u1, v0_uv), (u1, v1_uv), (u0, v1_uv)]
                for loop, uv in zip(f.loops, uvs):
                    loop[uv_layer].uv = uv
                created_faces.append(f)
            except ValueError:
                pass

    if cap_ends and len(rings[0]) >= 3:
        for ring_cap, flip in [(rings[0], True), (rings[-1], False)]:
            try:
                verts_cap = list(reversed(ring_cap)) if flip else list(ring_cap)
                f = bm.faces.new(verts_cap)
                f.material_index = mat_idx
                f.smooth = False
                for loop in f.loops:
                    loop[uv_layer].uv = (0.5, 0.5)
            except ValueError:
                pass
    return rings


def add_lathe(bm, profile_rz, segs=24, center=(0, 0, 0), mat_idx=0, uv_v_scale=1.0, axis="Z"):
    """Revolve a 2D [(radius, height), ...] profile around Z (or Y/X) with clean UVs."""
    uv_layer = bm.loops.layers.uv.verify()
    cx, cy, cz = center
    rings = []
    n_p = len(profile_rz)
    cum = [0.0]
    for i in range(1, n_p):
        dr = profile_rz[i][0] - profile_rz[i - 1][0]
        dz = profile_rz[i][1] - profile_rz[i - 1][1]
        cum.append(cum[-1] + math.hypot(dr, dz))

    for r, h in profile_rz:
        ring = []
        r_safe = max(r, 1e-4)
        for j in range(segs):
            ang = 2.0 * math.pi * j / segs
            ca, sa = math.cos(ang), math.sin(ang)
            if axis == "Z":
                pt = Vector((cx + r_safe * ca, cy + r_safe * sa, cz + h))
            elif axis == "Y":
                pt = Vector((cx + r_safe * ca, cy + h, cz + r_safe * sa))
            else:
                pt = Vector((cx + h, cy + r_safe * ca, cz + r_safe * sa))
            ring.append(bm.verts.new(pt))
        rings.append(ring)

    for i in range(n_p - 1):
        r0, r1 = rings[i], rings[i + 1]
        v0, v1 = cum[i] * uv_v_scale, cum[i + 1] * uv_v_scale
        for j in range(segs):
            jn = (j + 1) % segs
            try:
                f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
                f.material_index = mat_idx
                f.smooth = True
                u0, u1 = j / segs, (j + 1) / segs
                for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                    loop[uv_layer].uv = uv
            except ValueError:
                pass
    return rings


def add_torus_ring(bm, center, major_r, minor_r, maj_segs=48, min_segs=12, rot_euler=(0, 0, 0), mat_idx=0, flat_band=False, band_width=None):
    """Add a smooth circular ring or flat rectangular cross-section band (great for armillaries/wheel rims)."""
    uv_layer = bm.loops.layers.uv.verify()
    rot_m = Euler(rot_euler, "XYZ").to_matrix()
    ctr = Vector(center)
    rings = []
    for i in range(maj_segs):
        theta = 2.0 * math.pi * i / maj_segs
        ct, st = math.cos(theta), math.sin(theta)
        radial = Vector((ct, st, 0.0))
        up = Vector((0.0, 0.0, 1.0))
        ring = []
        if flat_band:
            bw = band_width if band_width is not None else minor_r * 3.0
            # Chamfered rectangular band cross-section (8 vertices)
            t = minor_r
            w = bw * 0.5
            ch = min(t, w) * 0.25
            prof = [
                (t, -w + ch), (t - ch, -w), (-t + ch, -w), (-t, -w + ch),
                (-t, w - ch), (-t + ch, w), (t - ch, w), (t, w - ch),
            ]
            for pr, pz in prof:
                local = radial * (major_r + pr) + up * pz
                ring.append(bm.verts.new(ctr + rot_m @ local))
        else:
            for j in range(min_segs):
                phi = 2.0 * math.pi * j / min_segs
                local = radial * (major_r + minor_r * math.cos(phi)) + up * (minor_r * math.sin(phi))
                ring.append(bm.verts.new(ctr + rot_m @ local))
        rings.append(ring)

    n_min = len(rings[0])
    for i in range(maj_segs):
        inext = (i + 1) % maj_segs
        r0, r1 = rings[i], rings[inext]
        u0, u1 = i / maj_segs * 4.0, (i + 1) / maj_segs * 4.0
        for j in range(n_min):
            jn = (j + 1) % n_min
            try:
                f = bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
                f.material_index = mat_idx
                f.smooth = True
                v0, v1 = j / n_min, (j + 1) / n_min
                for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                    loop[uv_layer].uv = uv
            except ValueError:
                pass
    return rings


def add_uv_card(bm, corners_4, mat_idx=0, uv_rect=(0.0, 0.0, 1.0, 1.0), bend=0.0, subdivisions=1):
    """Add a 1x1 or subdivided arched botanical/sail/wing UV quad with explicit UVs."""
    uv_layer = bm.loops.layers.uv.verify()
    p00, p10, p11, p01 = [Vector(c) for c in corners_4]
    u0, v0, u1, v1 = uv_rect
    n = max(1, int(subdivisions))
    grid = []
    # Compute face normal for bend offset
    nrm = (p10 - p00).cross(p01 - p00)
    if nrm.length > 1e-6:
        nrm.normalize()
    else:
        nrm = Vector((0, 0, 1))
    for iy in range(n + 1):
        ty = iy / n
        row = []
        for ix in range(n + 1):
            tx = ix / n
            p = (
                p00 * ((1 - tx) * (1 - ty))
                + p10 * (tx * (1 - ty))
                + p11 * (tx * ty)
                + p01 * ((1 - tx) * ty)
            )
            if abs(bend) > 1e-5:
                # Parabolic cup & arch
                arch = math.sin(ty * math.pi) * (0.65 + 0.35 * math.sin(tx * math.pi))
                p = p + nrm * (bend * arch)
            row.append(bm.verts.new(p))
        grid.append(row)

    for iy in range(n):
        for ix in range(n):
            v00 = grid[iy][ix]
            v10 = grid[iy][ix + 1]
            v11 = grid[iy + 1][ix + 1]
            v01 = grid[iy + 1][ix]
            try:
                f = bm.faces.new((v00, v10, v11, v01))
                f.material_index = mat_idx
                f.smooth = True
                ua = u0 + (u1 - u0) * (ix / n)
                ub = u0 + (u1 - u0) * ((ix + 1) / n)
                va = v0 + (v1 - v0) * (iy / n)
                vb = v0 + (v1 - v0) * ((iy + 1) / n)
                for loop, uv in zip(f.loops, [(ua, va), (ub, va), (ub, vb), (ua, vb)]):
                    loop[uv_layer].uv = uv
            except ValueError:
                pass


def bmesh_to_object(name, bm, materials, location=(0, 0, 0), auto_box_uv_scale=None, recalc_normals=True):
    """Convert BMesh to Blender Mesh Object, attach materials, smooth shade, link to scene."""
    if recalc_normals:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if auto_box_uv_scale is not None:
        ensure_box_uvs(bm, scale=auto_box_uv_scale)
    else:
        # Ensure UV layer exists
        bm.loops.layers.uv.verify()
    ngons = [f for f in bm.faces if len(f.verts) > 4]
    if ngons:
        bmesh.ops.triangulate(bm, faces=ngons)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in materials:
        me.materials.append(m)
    obj = bpy.data.objects.new(name, me)
    obj.location = Vector(location)
    bpy.context.collection.objects.link(obj)
    return obj


def ground_and_center_objects(objs, center_xy=True, flush_z=True):
    """Shift top-level objects so combined world bbox sits at Z=0 and optionally X/Y centered."""
    bpy.context.view_layer.update()
    bmin = Vector((1e9, 1e9, 1e9))
    bmax = Vector((-1e9, -1e9, -1e9))
    for o in objs:
        if o.type != "MESH":
            continue
        for corner in o.bound_box:
            wp = o.matrix_world @ Vector(corner)
            for k in range(3):
                bmin[k] = min(bmin[k], wp[k])
                bmax[k] = max(bmax[k], wp[k])
    dx = -0.5 * (bmin.x + bmax.x) if center_xy else 0.0
    dy = -0.5 * (bmin.y + bmax.y) if center_xy else 0.0
    dz = -bmin.z if flush_z else 0.0
    shift = Vector((dx, dy, dz))
    roots = [o for o in objs if o.parent is None]
    for r in roots:
        r.location += shift
    bpy.context.view_layer.update()


# ==============================================================================
# GLB EXPORT, VERIFICATION & MANIFEST REGISTRY
# ==============================================================================
def finalize_and_export_glb(
    objs,
    filename,
    center_xy=True,
    flush_z=True,
    bake_ao=True,
    ao_samples=14,
    ao_dark_floor=0.52,
    webp_quality=82,
):
    """Ground, bake BVH Vertex AO, export uncompressed GLB with embedded WebP PBR maps, and verify."""
    ground_and_center_objects(objs, center_xy=center_xy, flush_z=flush_z)
    if bake_ao:
        bake_vertex_ao(objs, samples=ao_samples, dark_floor=ao_dark_floor)

    filepath = os.path.join(CRAFT_MODELS_DIR, filename)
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
        export_tangents=True,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",
        export_image_format="WEBP",
        export_image_quality=webp_quality,
        export_draco_mesh_compression_enable=False,
    )
    bpy.ops.object.select_all(action="DESELECT")

    stats = inspect_glb(filepath)
    if stats["bytes"] > 3_000_000:
        # Retry with slightly tighter WebP quality to stay strictly <= 3 MB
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
            export_tangents=True,
            export_materials="EXPORT",
            export_vertex_color="ACTIVE",
            export_image_format="WEBP",
            export_image_quality=68,
            export_draco_mesh_compression_enable=False,
        )
        stats = inspect_glb(filepath)
    assert stats["bytes"] <= 3_000_000, f"{filename} exceeded 3MB ({stats['bytes']} bytes)!"
    print(
        f"[CRAFT-V3] {filename:30s} | {stats['tris']:6d} tris | "
        f"{stats['bytes']/1024:6.1f} KB | size={stats['size']} | "
        f"tex={stats['num_images']} | vcol={stats['has_vcol']} | nodes={stats['nodes']}"
    )
    return stats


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
    images = gltf.get("images", [])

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
    has_vcol = False
    bmin = Vector((1e9, 1e9, 1e9))
    bmax = Vector((-1e9, -1e9, -1e9))
    node_names = []

    for ni, nd in enumerate(nodes):
        wm = node_world_matrix(ni)
        node_names.append(nd.get("name", f"node_{ni}"))
        if "mesh" in nd:
            mesh = meshes[nd["mesh"]]
            for prim in mesh.get("primitives", []):
                attrs = prim.get("attributes", {})
                if "TEXCOORD_0" not in attrs:
                    has_uv = False
                if "COLOR_0" in attrs:
                    has_vcol = True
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
        "rel_path": f"./assets/craft-v3/{os.path.basename(filepath)}",
        "bytes": os.path.getsize(filepath),
        "kb": round(os.path.getsize(filepath) / 1024.0, 1),
        "tris": total_tris,
        "has_uv": has_uv,
        "has_vcol": has_vcol,
        "num_images": len(images),
        "bbox_min": [round(v, 3) for v in bmin],
        "bbox_max": [round(v, 3) for v in bmax],
        "size": [round(bmax[k] - bmin[k], 3) for k in range(3)],
        "materials": materials,
        "nodes": node_names,
        "draco": "KHR_draco_mesh_compression" in gltf.get("extensionsUsed", []),
    }


def update_manifest(entries_dict):
    """Merge new asset stats into assets/craft-v3/manifest.json atomically."""
    data = {"version": "craft-v3", "convention": "Y-up meters, base flush Y=0, forward -Z, uncompressed GLB + WebP PBR + COLOR_0 BVH AO", "models": {}}
    if os.path.exists(MANIFEST_PATH):
        try:
            with open(MANIFEST_PATH, "r") as f:
                data = json.load(f)
        except Exception:
            pass
    data.setdefault("models", {}).update(entries_dict)
    tmp = MANIFEST_PATH + f".tmp.{os.getpid()}"
    with open(tmp, "w") as f:
        json.dump(data, f, indent=2, sort_keys=True)
    os.replace(tmp, MANIFEST_PATH)


# ==============================================================================
# CYCLES STUDIO CONTACT SHEET RENDERER (RE-IMPORTS ACTUAL EXPORTED GLBS!)
# ==============================================================================
def render_glb_thumbnail(glb_path, out_png, res_x=640, res_y=480, samples=28, azim_deg=38.0, elev_deg=22.0, accent_rgb=(0.55, 0.78, 1.0)):
    """Re-import an exported .glb into a clean museum studio Cyclorama and render with Cycles + OIDN."""
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=glb_path)

    imported = [o for o in bpy.data.objects if o.type == "MESH"]
    bpy.context.view_layer.update()
    bmin = Vector((1e9, 1e9, 1e9))
    bmax = Vector((-1e9, -1e9, -1e9))
    for o in imported:
        for c in o.bound_box:
            wp = o.matrix_world @ Vector(c)
            for k in range(3):
                bmin[k] = min(bmin[k], wp[k])
                bmax[k] = max(bmax[k], wp[k])

    center = 0.5 * (bmin + bmax)
    size = bmax - bmin
    radius = max(0.12, 0.5 * size.length)

    # Multiply vertex color AO into Principled BSDF in Cycles preview (glTF importer creates Color Attribute node or leaves it)
    # Dark obsidian matte-satin studio floor
    bpy.ops.mesh.primitive_plane_add(size=max(30.0, radius * 24.0), location=(center.x, center.y, bmin.z - 0.002))
    floor = bpy.context.active_object
    fmat = bpy.data.materials.new("StudioFloor")
    fmat.use_nodes = True
    fbsdf = fmat.node_tree.nodes["Principled BSDF"]
    fbsdf.inputs["Base Color"].default_value = (0.095, 0.105, 0.125, 1.0)
    fbsdf.inputs["Roughness"].default_value = 0.44
    floor.data.materials.append(fmat)

    # Studio environment gradient world
    world = bpy.data.worlds.new("StudioWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    wn = world.node_tree.nodes
    bg = wn.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.085, 0.098, 0.128, 1.0)
        bg.inputs["Strength"].default_value = 1.25

    # Camera framed at clean 3/4 hero angle — fit tall towers/masts completely inside vertical FOV!
    az = math.radians(azim_deg)
    el = math.radians(elev_deg)
    # 52mm lens on 36x24 sensor -> vertical half-FOV ~ 13 deg -> need dist >= max_z / (2*tan(13)) ~ 2.25*size.z
    dist = max(radius * 2.55, size.z * 2.38, max(size.x, size.y) * 1.95)
    cam_pos = center + Vector((
        dist * math.cos(el) * math.sin(az),
        dist * math.cos(el) * math.cos(az),
        dist * math.sin(el),
    ))
    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.lens = 52.0
    cam_data.clip_start = max(0.01, radius * 0.01)
    cam_data.clip_end = max(200.0, radius * 80.0)
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = cam_pos
    direction = (center - cam_pos).normalized()
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam_obj

    # 3-Point Museum Lighting (Warm Key + Cool Rim + Soft Top/Fill)
    def add_area(name, offset, energy_scale, sz, color):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.shape = "RECTANGLE"
        ld.size = sz * radius
        ld.size_y = sz * 0.7 * radius
        ld.energy = energy_scale * (radius * radius)
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = center + Vector(offset) * radius
        lo.rotation_euler = (center - lo.location).normalized().to_track_quat("-Z", "Y").to_euler()

    add_area("Key", (2.4, 2.0, 2.6), 190.0, 2.2, (1.0, 0.93, 0.84))
    add_area("Rim", (-2.2, -2.5, 2.0), 145.0, 2.0, accent_rgb)
    add_area("Fill", (-2.6, 1.8, 1.2), 55.0, 3.2, (0.76, 0.84, 1.0))

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 6
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = out_png
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    bpy.ops.render.render(write_still=True)


def stitch_contact_sheet(tile_pngs, cols, out_png, pad=10, bg_rgb=(0.05, 0.055, 0.068)):
    """Stitch rendered Blender PNG tiles into a single crisp contact sheet using bpy.data.images + NumPy."""
    if not tile_pngs:
        return
    tiles = []
    for p in tile_pngs:
        img = bpy.data.images.load(p, check_existing=False)
        w, h = img.size[0], img.size[1]
        arr = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(arr)
        tiles.append(arr.reshape((h, w, 4)))
        bpy.data.images.remove(img)

    th, tw, _ = tiles[0].shape
    rows = math.ceil(len(tiles) / cols)
    sh = rows * th + (rows + 1) * pad
    sw = cols * tw + (cols + 1) * pad
    canvas = np.empty((sh, sw, 4), dtype=np.float32)
    canvas[:, :, 0] = bg_rgb[0]
    canvas[:, :, 1] = bg_rgb[1]
    canvas[:, :, 2] = bg_rgb[2]
    canvas[:, :, 3] = 1.0

    for idx, t in enumerate(tiles):
        r = idx // cols
        c = idx % cols
        # Blender image y=0 is bottom, so row 0 goes at the TOP
        y0 = (rows - 1 - r) * (th + pad) + pad
        x0 = c * (tw + pad) + pad
        canvas[y0 : y0 + th, x0 : x0 + tw, :] = t

    out_img = bpy.data.images.new("ContactSheet", width=sw, height=sh, alpha=False)
    out_img.pixels.foreach_set(canvas.ravel())
    out_img.filepath_raw = out_png
    out_img.file_format = "PNG"
    out_img.save()
    bpy.data.images.remove(out_img)
    print(f"[SHEET] Saved {out_png} ({sw}x{sh}, {len(tiles)} tiles)")
