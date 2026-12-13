#!/usr/bin/env python3
"""
pbr-tools.py — Standalone PBR Texture Processor for Next-Gen Afterlight WebGL2

Runnable via:
  /Users/brandonvelez/.local/bin/uv run --with pillow --with numpy python3 engine/afterlight/pbr-tools.py <raw_dir> <out_dir>

Converts every PNG in <raw_dir> into:
  1. High-res .webp albedo (<stem>.webp, max_dim=1536, quality=88)
     - Automatic alpha-cutout RGBA .webp for foliage/atlas/leaf/ivy/frond filenames:
       converts black #000000 backgrounds into smooth anti-aliased alpha WITH iterative
       foreground color-fringe decontamination so foliage cards have ZERO black halos!
  2. Multi-scale Scharr tangent-space normal map (<stem>-n.webp)
     - Blends fine + medium + broad height scales for crisp architectural lighting relief.
  3. Physically sensible roughness map (<stem>-r.webp)
     - Derived from local luminance + micro-variance + material class presets
       (stone, wood, metal, plaster, marble, moss).
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Tuple

import numpy as np
from PIL import Image


CUTOUT_KEYWORDS = ("foliage", "leaf", "leaves", "ivy", "frond", "fern", "vine", "bough", "bamboo_moss", "banner_cloth", "rose_window")
SKIP_PBR_MAPS_KEYWORDS = ("_sky", "_mask")

# (roughness_min, roughness_max, variance_weight, invert_luma_weight)
MATERIAL_PRESETS = {
    "marble":  (0.16, 0.50, 0.35, 0.65),
    "metal":   (0.16, 0.54, 0.30, 0.70),
    "wood":    (0.54, 0.88, 0.32, 0.68),
    "plaster": (0.68, 0.94, 0.28, 0.72),
    "moss":    (0.54, 0.88, 0.25, 0.75),
    "stone":   (0.62, 0.94, 0.36, 0.64),
}


def detect_material_class(stem: str) -> str:
    s = stem.lower()
    if any(k in s for k in ("marble", "tile", "granite", "polish", "obsidian")):
        return "marble"
    if any(k in s for k in ("metal", "gold", "bronze", "brass", "iron", "steel", "copper", "silver", "blade")):
        return "metal"
    if any(k in s for k in ("wood", "oak", "cedar", "timber", "plank", "bark", "pew", "beam")):
        return "wood"
    if any(k in s for k in ("plaster", "stucco", "fresco", "chalk", "limewash")):
        return "plaster"
    if any(k in s for k in ("moss", "foliage", "leaf", "leaves", "ivy", "frond", "fern", "atlas", "grass", "vine")):
        return "moss"
    return "stone"


def is_foliage_filename(stem: str) -> bool:
    s = stem.lower()
    if "weathering" in s:
        return False
    return any(k in s for k in CUTOUT_KEYWORDS)


def should_skip_pbr_maps(stem: str) -> bool:
    s = stem.lower()
    return any(k in s for k in SKIP_PBR_MAPS_KEYWORDS)


def resize_max_dim(img: Image.Image, max_dim: int) -> Image.Image:
    w, h = img.size
    longest = max(w, h)
    if longest <= max_dim:
        return img
    scale = max_dim / float(longest)
    nw = max(1, int(round(w * scale)))
    nh = max(1, int(round(h * scale)))
    return img.resize((nw, nh), Image.Resampling.LANCZOS)


def separable_box_blur(arr: np.ndarray, radius: int, wrap: bool = True) -> np.ndarray:
    """Fast vectorized O(H*W) separable box blur (3 passes approximate a true Gaussian)."""
    if radius <= 0:
        return arr.copy()
    k = 2 * radius + 1
    mode = "wrap" if wrap else "edge"

    def blur_1d_axis1(x: np.ndarray) -> np.ndarray:
        padded = np.pad(x, ((0, 0), (radius, radius)), mode=mode)
        cs = np.cumsum(np.pad(padded, ((0, 0), (1, 0)), mode="constant"), axis=1)
        return (cs[:, k:] - cs[:, :-k]) / float(k)

    def blur_1d_axis0(x: np.ndarray) -> np.ndarray:
        padded = np.pad(x, ((radius, radius), (0, 0)), mode=mode)
        cs = np.cumsum(np.pad(padded, ((1, 0), (0, 0)), mode="constant"), axis=0)
        return (cs[k:, :] - cs[:-k, :]) / float(k)

    out = arr.astype(np.float32, copy=False)
    for _ in range(2):
        out = blur_1d_axis1(out)
        out = blur_1d_axis0(out)
    return out


def scharr_gradients(h: np.ndarray, wrap: bool = True) -> Tuple[np.ndarray, np.ndarray]:
    """Rotationally isotropic 3x3 Scharr derivatives (dx, dy)."""
    mode = "wrap" if wrap else "edge"
    p = np.pad(h, ((1, 1), (1, 1)), mode=mode)
    # Scharr X: [[-3, 0, 3], [-10, 0, 10], [-3, 0, 3]] / 32
    gx = (
        3.0 * (p[:-2, 2:] - p[:-2, :-2])
        + 10.0 * (p[1:-1, 2:] - p[1:-1, :-2])
        + 3.0 * (p[2:, 2:] - p[2:, :-2])
    ) * (1.0 / 32.0)
    # Scharr Y: [[-3, -10, -3], [0, 0, 0], [3, 10, 3]] / 32
    gy = (
        3.0 * (p[2:, :-2] - p[:-2, :-2])
        + 10.0 * (p[2:, 1:-1] - p[:-2, 1:-1])
        + 3.0 * (p[2:, 2:] - p[:-2, 2:])
    ) * (1.0 / 32.0)
    return gx, gy


def make_foliage_alpha_and_decontaminate(rgba: np.ndarray) -> np.ndarray:
    """
    Converts black #000000 backgrounds cleanly to smooth anti-aliased alpha and runs
    iterative foreground color-fringe decontamination so GPU bilinear/mipmap filtering
    produces ZERO black halos around leaves and fronds.
    """
    rgb = rgba[:, :, :3].astype(np.float32) / 255.0
    src_a = rgba[:, :, 3].astype(np.float32) / 255.0

    if src_a.min() < 0.96:
        # Respect existing alpha channel and still decontaminate RGB fringe
        alpha = src_a
    else:
        # Derive clean anti-aliased alpha from luminance + max-channel energy
        max_c = np.max(rgb, axis=2)
        luma = 0.2126 * rgb[:, :, 0] + 0.7152 * rgb[:, :, 1] + 0.0722 * rgb[:, :, 2]
        signal = np.maximum(max_c, luma * 1.15)
        lo, hi = 0.032, 0.145
        t = np.clip((signal - lo) / (hi - lo), 0.0, 1.0)
        alpha = t * t * (3.0 - 2.0 * t)
        # Gentle 1px feather smoothing only near edge transitions
        alpha_blur = separable_box_blur(alpha, radius=1, wrap=False)
        edge_band = (alpha > 0.01) & (alpha < 0.99)
        alpha = np.where(edge_band, 0.65 * alpha + 0.35 * alpha_blur, alpha)
        alpha = np.where(alpha < 0.02, 0.0, alpha)

    # Color-fringe decontamination: erode opaque foreground mask inward by 2px so dark
    # anti-aliased rim pixels NEVER seed the bleed — only pure interior foliage color bleeds outward!
    core = alpha > 0.92
    for _ in range(2):
        pc = np.pad(core, ((1, 1), (1, 1)), mode="constant", constant_values=False)
        core = (
            pc[:-2, 1:-1] & pc[2:, 1:-1] & pc[1:-1, :-2] & pc[1:-1, 2:] & pc[1:-1, 1:-1]
        )
    # Fallback to un-eroded alpha if foliage stems are ultra-thin (< 4px wide)
    if not np.any(core):
        core = alpha > 0.72

    valid = core.astype(np.float32)
    bleed_rgb = rgb * valid[:, :, None]
    bleed_w = valid.copy()

    offsets = [
        (-1, -1, 0.707), (-1, 0, 1.0), (-1, 1, 0.707),
        (0, -1, 1.0),                  (0, 1, 1.0),
        (1, -1, 0.707),  (1, 0, 1.0),  (1, 1, 0.707),
    ]

    for _ in range(14):
        need = bleed_w < 0.5
        if not np.any(need):
            break
        acc_rgb = np.zeros_like(bleed_rgb)
        acc_w = np.zeros_like(bleed_w)
        p_rgb = np.pad(bleed_rgb, ((1, 1), (1, 1), (0, 0)), mode="edge")
        p_w = np.pad(bleed_w, ((1, 1), (1, 1)), mode="edge")
        h, w = bleed_w.shape
        for dy, dx, ow in offsets:
            y0, y1 = 1 + dy, 1 + dy + h
            x0, x1 = 1 + dx, 1 + dx + w
            nw = p_w[y0:y1, x0:x1] * ow
            acc_rgb += p_rgb[y0:y1, x0:x1] * nw[:, :, None]
            acc_w += nw
        fill = need & (acc_w > 1e-4)
        safe_w = np.maximum(acc_w, 1e-4)
        bleed_rgb = np.where(fill[:, :, None], acc_rgb / safe_w[:, :, None], bleed_rgb)
        bleed_w = np.where(fill, 1.0, bleed_w)

    # Pure interior keeps original RGB; edge rim & transparent pixels take clean bled interior RGB
    out_rgb = np.where(core[:, :, None], rgb, bleed_rgb)

    out = np.empty_like(rgba)
    out[:, :, :3] = np.clip(np.round(out_rgb * 255.0), 0, 255).astype(np.uint8)
    out[:, :, 3] = np.clip(np.round(alpha * 255.0), 0, 255).astype(np.uint8)
    return out


def generate_multiscale_normal(rgb_f32: np.ndarray, strength: float, tileable: bool) -> np.ndarray:
    """Multi-scale Scharr tangent-space normal map (OpenGL +Y up for Three.js)."""
    height = (0.299 * rgb_f32[:, :, 0] + 0.587 * rgb_f32[:, :, 1] + 0.114 * rgb_f32[:, :, 2]).astype(np.float32)

    # Mild percentile contrast normalization so pale plaster & dark basalt both get crisp relief
    lo, hi = float(np.percentile(height, 2)), float(np.percentile(height, 98))
    span = max(hi - lo, 0.08)
    h_norm = np.clip((height - lo) / span, 0.0, 1.0)

    h_fine = h_norm
    h_med = separable_box_blur(h_norm, radius=2, wrap=tileable)
    h_broad = separable_box_blur(h_norm, radius=6, wrap=tileable)

    gx1, gy1 = scharr_gradients(h_fine, wrap=tileable)
    gx2, gy2 = scharr_gradients(h_med, wrap=tileable)
    gx3, gy3 = scharr_gradients(h_broad, wrap=tileable)

    # Blend detail + medium + broad height slopes
    gx = (gx1 * 0.52 + gx2 * 0.32 + gx3 * 0.16) * (3.2 * strength)
    gy = (gy1 * 0.52 + gy2 * 0.32 + gy3 * 0.16) * (3.2 * strength)

    # Three.js OpenGL tangent space: +X right, +Y up (invert image-Y slope -> +gy), +Z out
    nx = -gx
    ny = gy
    nz = np.ones_like(nx)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-12)
    nx *= inv_len
    ny *= inv_len
    nz *= inv_len

    out = np.empty((height.shape[0], height.shape[1], 3), dtype=np.uint8)
    out[:, :, 0] = np.clip(np.round((nx * 0.5 + 0.5) * 255.0), 0, 255).astype(np.uint8)
    out[:, :, 1] = np.clip(np.round((ny * 0.5 + 0.5) * 255.0), 0, 255).astype(np.uint8)
    out[:, :, 2] = np.clip(np.round((nz * 0.5 + 0.5) * 255.0), 0, 255).astype(np.uint8)
    return out


def generate_roughness_map(rgb_f32: np.ndarray, mat_class: str, tileable: bool) -> np.ndarray:
    """Physically sensible roughness map from local luminance + micro-variance + material preset."""
    r_min, r_max, var_w, luma_w = MATERIAL_PRESETS.get(mat_class, MATERIAL_PRESETS["stone"])
    luma = (0.2126 * rgb_f32[:, :, 0] + 0.7152 * rgb_f32[:, :, 1] + 0.0722 * rgb_f32[:, :, 2]).astype(np.float32)

    # Normalize local luminance into [0, 1]
    lo, hi = float(np.percentile(luma, 3)), float(np.percentile(luma, 97))
    l_norm = np.clip((luma - lo) / max(hi - lo, 0.08), 0.0, 1.0)

    # Local micro-variance (high roughness in porous crevices & grainy cracks)
    mean_local = separable_box_blur(l_norm, radius=3, wrap=tileable)
    sq_diff = (l_norm - mean_local) ** 2
    var_local = np.sqrt(np.maximum(separable_box_blur(sq_diff, radius=3, wrap=tileable), 0.0))
    var_norm = np.clip(var_local * 4.2, 0.0, 1.0)

    # Darker recessed grooves + higher local variance => higher roughness
    inv_luma = 1.0 - l_norm
    raw_r = np.clip(inv_luma * luma_w + var_norm * var_w, 0.0, 1.0)
    rough = r_min + raw_r * (r_max - r_min)

    gray = np.clip(np.round(rough * 255.0), 0, 255).astype(np.uint8)
    # Save as 3-channel grayscale so .g sampling in Three.js is always exact
    return np.stack([gray, gray, gray], axis=2)


def process_png(
    src_path: Path,
    out_dir: Path,
    max_dim: int,
    quality: int,
    normal_strength: float,
    forced_class: str,
) -> dict:
    stem = src_path.stem
    foliage = is_foliage_filename(stem)
    mat_class = detect_material_class(stem) if forced_class == "auto" else forced_class

    with Image.open(src_path) as im:
        im = resize_max_dim(im, max_dim)
        rgba = np.asarray(im.convert("RGBA"))

    if foliage:
        rgba = make_foliage_alpha_and_decontaminate(rgba)
        albedo_img = Image.fromarray(rgba, mode="RGBA")
    else:
        albedo_img = Image.fromarray(rgba[:, :, :3], mode="RGB")

    rgb_f32 = rgba[:, :, :3].astype(np.float32) / 255.0
    tileable = not foliage
    skip_maps = should_skip_pbr_maps(stem)

    out_dir.mkdir(parents=True, exist_ok=True)
    albedo_path = out_dir / f"{stem}.webp"
    normal_path = out_dir / f"{stem}-n.webp"
    rough_path = out_dir / f"{stem}-r.webp"

    if foliage:
        albedo_img.save(albedo_path, format="WEBP", quality=max(quality, 90), method=4)
    else:
        albedo_img.save(albedo_path, format="WEBP", quality=quality, method=6)

    normal_kb = 0.0
    rough_kb = 0.0
    if not skip_maps:
        normal_arr = generate_multiscale_normal(rgb_f32, normal_strength, tileable=tileable)
        rough_arr = generate_roughness_map(rgb_f32, mat_class, tileable=tileable)
        Image.fromarray(normal_arr, mode="RGB").save(normal_path, format="WEBP", quality=max(quality, 90), method=6)
        Image.fromarray(rough_arr, mode="RGB").save(rough_path, format="WEBP", quality=min(quality, 86), method=6)
        normal_kb = normal_path.stat().st_size / 1024.0
        rough_kb = rough_path.stat().st_size / 1024.0

    return {
        "name": src_path.name,
        "size": f"{albedo_img.width}x{albedo_img.height}",
        "class": mat_class,
        "foliage_alpha": foliage,
        "albedo_kb": albedo_path.stat().st_size / 1024.0,
        "normal_kb": normal_kb,
        "rough_kb": rough_kb,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Convert raw PNG textures into Afterlight WebP PBR sets (albedo, multi-scale Scharr normal, roughness, & halo-free foliage alpha)."
    )
    parser.add_argument("raw_dir", type=Path, help="Input directory containing source .png textures")
    parser.add_argument("out_dir", type=Path, help="Output directory for .webp PBR sets")
    parser.add_argument("--max-dim", type=int, default=1536, help="Maximum texture dimension in pixels (default: 1536)")
    parser.add_argument("--quality", type=int, default=88, help="WebP albedo quality 1..100 (default: 88)")
    parser.add_argument("--normal-strength", type=float, default=1.0, help="Normal map slope strength multiplier (default: 1.0)")
    parser.add_argument(
        "--material-class",
        choices=["auto", *MATERIAL_PRESETS.keys()],
        default="auto",
        help="Override material roughness preset (default: auto-detect from filename)",
    )
    parser.add_argument("--recursive", action="store_true", help="Scan subdirectories recursively")
    args = parser.parse_args(argv)

    if not args.raw_dir.exists() or not args.raw_dir.is_dir():
        print(f"[pbr-tools] Error: raw_dir not found: {args.raw_dir}", file=sys.stderr)
        return 1

    exts = {".png", ".jpg", ".jpeg"}
    it = args.raw_dir.rglob("*") if args.recursive else args.raw_dir.glob("*")
    pngs = sorted(p for p in it if p.is_file() and p.suffix.lower() in exts)
    if not pngs:
        print(f"[pbr-tools] No .png/.jpg files found in {args.raw_dir}")
        return 0

    print(f"[pbr-tools] Processing {len(pngs)} PNG(s): {args.raw_dir} -> {args.out_dir} (max_dim={args.max_dim}, q={args.quality})")
    for p in pngs:
        rel_parent = p.parent.relative_to(args.raw_dir)
        target_dir = args.out_dir / rel_parent
        info = process_png(p, target_dir, args.max_dim, args.quality, args.normal_strength, args.material_class)
        tag = "RGBA-cutout" if info["foliage_alpha"] else "RGB"
        print(
            f"  [ok] {info['name']} ({info['size']}, {info['class']}, {tag}) -> "
            f"albedo {info['albedo_kb']:.1f}KB, normal {info['normal_kb']:.1f}KB, rough {info['rough_kb']:.1f}KB"
        )
    print(f"[pbr-tools] Done ({len(pngs)} texture sets written).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
