#!/usr/bin/env python3
"""Paint a dark RIZHON wall backdrop from Reiner's town kit."""

from __future__ import annotations

import argparse
import tarfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


KIT_TGZ = Path("/cursor/stores/bot/lozd-art/wesnoth-clean.tgz")
KIT_FALLBACK = Path("/tmp/lozd-reiner/clean")


def resolve_kit(explicit: str | None) -> Path:
    if explicit:
        return Path(explicit)
    if KIT_FALLBACK.exists():
        return KIT_FALLBACK
    if KIT_TGZ.exists():
        dest = Path("/tmp/lozd-reiner")
        dest.mkdir(parents=True, exist_ok=True)
        with tarfile.open(KIT_TGZ) as archive:
            archive.extractall(dest)
        return dest / "clean"
    raise FileNotFoundError("Reiner kit missing: extract wesnoth-clean.tgz first")


def key_magenta(image: Image.Image) -> Image.Image:
    arr = np.array(image.convert("RGBA"))
    rgb = arr[..., :3].astype(np.int16)
    magenta = (rgb[..., 0] > 180) & (rgb[..., 2] > 180) & (rgb[..., 1] < 120)
    arr[..., 3] = np.where(magenta, 0, arr[..., 3])
    return Image.fromarray(arr, "RGBA")


def grade(image: Image.Image, sat: float = 0.62, warm: float = 0.7, contrast: float = 0.92) -> Image.Image:
    arr = np.array(image).astype(np.float32)
    rgb = arr[..., :3]
    luma = (0.3 * rgb[..., 0] + 0.59 * rgb[..., 1] + 0.11 * rgb[..., 2])[..., None]
    rgb = luma + (rgb - luma) * sat
    rgb[..., 0] *= 1 + 0.04 * warm
    rgb[..., 1] *= 1 + 0.01 * warm
    rgb[..., 2] *= 1 - 0.05 * warm
    rgb = (rgb - 128) * contrast + 128
    arr[..., :3] = np.clip(rgb, 0, 255)
    return Image.fromarray(arr.astype(np.uint8), "RGBA")


def prepared(path: Path, height: int) -> Image.Image:
    image = grade(key_magenta(Image.open(path)))
    width = max(1, round(image.width * (height / image.height)))
    return image.resize((width, height), Image.Resampling.LANCZOS)


def paste(base: Image.Image, sprite: Image.Image, x: int, y: int) -> None:
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    layer.alpha_composite(sprite, (x, y))
    base.alpha_composite(layer)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--kit", default=None)
    parser.add_argument("--out", default="public/assets/campaign/menu-rizhon.jpg")
    args = parser.parse_args()
    kit = resolve_kit(args.kit)

    width, height = 1920, 1080
    canvas = Image.new("RGBA", (width, height), (18, 16, 14, 255))
    draw = ImageDraw.Draw(canvas)
    for y in range(height):
        t = y / height
        sky = (
            int(46 + 28 * (1 - t)),
            int(42 + 22 * (1 - t)),
            int(38 + 16 * (1 - t)),
        )
        draw.line([(0, y), (width, y)], fill=sky + (255,))
    draw.rectangle((0, 620, width, height), fill=(62, 64, 46, 255))
    draw.rectangle((0, 700, width, height), fill=(52, 50, 36, 255))

    wall = prepared(kit / "walls/wall_segment.png", 168)
    tower = prepared(kit / "walls/wall_tower.png", 280)
    gate = prepared(kit / "walls/gatehouse_closed.png", 250)
    house = prepared(kit / "buildings/house_halftimber_front_b.png", 168)
    house_b = prepared(kit / "buildings/house_halftimber_front_c.png", 156)
    tree = prepared(kit / "buildings/tree_14.png", 150)
    tree_b = prepared(kit / "buildings/tree_08.png", 128)
    banner = prepared(kit / "props/banner_blue.png", 92)

    wall_y = 548
    x = -40
    while x < width + 40:
        paste(canvas, wall, x, wall_y)
        x += wall.width - 8

    paste(canvas, tower, 210, 430)
    paste(canvas, tower, 1430, 430)
    paste(canvas, gate, 835, 448)
    paste(canvas, house, 430, 620)
    paste(canvas, house_b, 1280, 628)
    paste(canvas, tree, 80, 700)
    paste(canvas, tree_b, 1680, 710)
    paste(canvas, tree, 1560, 760)
    paste(canvas, banner, 790, 500)
    paste(canvas, banner, 1088, 500)

    painted = canvas.filter(ImageFilter.GaussianBlur(radius=0.6))
    shade = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    shade_draw = ImageDraw.Draw(shade)
    shade_draw.rectangle((0, 0, width, height), fill=(10, 8, 6, 36))
    shade_draw.ellipse((-200, -160, width + 200, 420), fill=(18, 16, 14, 40))
    painted = Image.alpha_composite(painted, shade)
    vignette = Image.new("L", (width, height), 0)
    vig_draw = ImageDraw.Draw(vignette)
    vig_draw.ellipse((80, 40, width - 80, height - 20), fill=255)
    vignette = vignette.filter(ImageFilter.GaussianBlur(radius=90))
    dark = Image.new("RGBA", (width, height), (8, 7, 6, 255))
    painted = Image.composite(painted, dark, vignette)

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    painted.convert("RGB").save(out, quality=90)
    print("wrote", out)


if __name__ == "__main__":
    main()
