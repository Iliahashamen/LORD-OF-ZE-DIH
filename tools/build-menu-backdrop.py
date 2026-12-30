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
ROOT = Path(__file__).resolve().parents[1]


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
    sx = max(0, x)
    sy = max(0, y)
    crop_x = max(0, -x)
    crop_y = max(0, -y)
    if crop_x or crop_y:
        sprite = sprite.crop((crop_x, crop_y, sprite.width, sprite.height))
    if sx >= base.width or sy >= base.height or sprite.width <= 0 or sprite.height <= 0:
        return
    layer.alpha_composite(sprite, (sx, sy))
    base.alpha_composite(layer)


def tile_fill(canvas: Image.Image, tile: Image.Image, box: tuple[int, int, int, int], shade: float = 1.0) -> None:
    left, top, right, bottom = box
    graded = tile
    if shade != 1.0:
        arr = np.array(tile).astype(np.float32)
        arr[..., :3] = np.clip(arr[..., :3] * shade, 0, 255)
        graded = Image.fromarray(arr.astype(np.uint8), "RGBA")
    y = top
    while y < bottom:
        x = left
        while x < right:
            paste(canvas, graded, x, y)
            x += graded.width
        y += graded.height


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--kit", default=None)
    parser.add_argument("--out", default="public/assets/campaign/menu-rizhon.jpg")
    args = parser.parse_args()
    kit = resolve_kit(args.kit)

    width, height = 1920, 1080
    canvas = Image.new("RGBA", (width, height), (28, 32, 24, 255))
    draw = ImageDraw.Draw(canvas)
    for y in range(height):
        t = y / height
        sky = (
            int(58 + 18 * (1 - t)),
            int(56 + 16 * (1 - t)),
            int(46 + 10 * (1 - t)),
        )
        draw.line([(0, y), (width, y)], fill=sky + (255,))

    grass = Image.open(ROOT / "public/assets/campaign/tile-grass.png").convert("RGBA").resize((96, 96), Image.Resampling.NEAREST)
    grass_b = Image.open(ROOT / "public/assets/campaign/tile-grass-b.png").convert("RGBA").resize((96, 96), Image.Resampling.NEAREST)
    wheat = grade(key_magenta(Image.open(kit / "ground/wheat_field_tile.png")), sat=0.55, warm=0.65, contrast=0.9)
    wheat = wheat.resize((128, 128), Image.Resampling.LANCZOS)

    tile_fill(canvas, grass, (0, 250, width, height), shade=0.72)
    tile_fill(canvas, grass_b, (0, 430, width, height), shade=0.62)
    def wheat_patch(x: int, y: int) -> None:
        patch = wheat.copy()
        mask = Image.new("L", patch.size, 0)
        ImageDraw.Draw(mask).ellipse((6, 10, patch.width - 6, patch.height - 8), fill=255)
        mask = mask.filter(ImageFilter.GaussianBlur(radius=8))
        patch.putalpha(mask)
        paste(canvas, patch, x, y)

    wheat_patch(70, 292)
    wheat_patch(168, 318)
    wheat_patch(1548, 286)
    wheat_patch(1668, 314)

    wall = prepared(kit / "walls/wall_segment.png", 168)
    tower = prepared(kit / "walls/wall_tower.png", 280)
    gate = prepared(kit / "walls/gatehouse_closed.png", 250)
    house = prepared(kit / "buildings/house_halftimber_front_b.png", 150)
    house_b = prepared(kit / "buildings/house_halftimber_front_c.png", 138)
    house_c = prepared(kit / "buildings/house_halftimber_front_a.png", 128)
    farm = prepared(kit / "buildings/farmhouse.png", 118)
    tree = prepared(kit / "buildings/tree_14.png", 150)
    tree_b = prepared(kit / "buildings/tree_08.png", 128)
    tree_c = prepared(kit / "buildings/tree_05.png", 110)
    banner = prepared(kit / "props/banner_blue.png", 92)

    # Village and ground behind the wall so the backdrop reads as a scene.
    paste(canvas, tree_c, 40, 268)
    paste(canvas, house_c, 150, 318)
    paste(canvas, farm, 310, 332)
    paste(canvas, house_b, 470, 324)
    paste(canvas, tree, 620, 286)
    paste(canvas, house, 1180, 322)
    paste(canvas, farm, 1340, 336)
    paste(canvas, house_c, 1490, 318)
    paste(canvas, tree_b, 1688, 274)
    paste(canvas, tree, 1800, 300)

    wall_y = 548
    inset = 8
    wall_tile = wall.crop((inset, 0, wall.width - inset, wall.height))
    strip = Image.new("RGBA", (width + wall_tile.width, wall_tile.height), (0, 0, 0, 0))
    x = 0
    step = max(16, wall_tile.width - 22)
    while x < strip.width:
        strip.alpha_composite(wall_tile, (x, 0))
        x += step
    paste(canvas, strip, -20, wall_y)

    paste(canvas, tower, 210, 430)
    paste(canvas, tower, 1430, 430)
    paste(canvas, gate, 835, 448)
    paste(canvas, banner, 790, 500)
    paste(canvas, banner, 1088, 500)

    # Foreground yard, road to the gate, and a few nearer houses.
    road = Image.new("RGBA", (240, height - 690), (0, 0, 0, 0))
    road_draw = ImageDraw.Draw(road)
    road_draw.polygon([(48, 0), (192, 0), (230, road.height), (10, road.height)], fill=(122, 98, 68, 235))
    paste(canvas, road, 840, 690)
    paste(canvas, house, 430, 700)
    paste(canvas, house_b, 1280, 708)
    paste(canvas, tree, 80, 760)
    paste(canvas, tree_b, 1680, 770)
    paste(canvas, tree, 1560, 820)

    painted = canvas.filter(ImageFilter.GaussianBlur(radius=0.45))
    shade = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    shade_draw = ImageDraw.Draw(shade)
    shade_draw.rectangle((0, 0, width, height), fill=(10, 8, 6, 28))
    painted = Image.alpha_composite(painted, shade)
    vignette = Image.new("L", (width, height), 0)
    vig_draw = ImageDraw.Draw(vignette)
    vig_draw.ellipse((40, 20, width - 40, height - 10), fill=255)
    vignette = vignette.filter(ImageFilter.GaussianBlur(radius=70))
    dark = Image.new("RGBA", (width, height), (12, 11, 9, 255))
    painted = Image.composite(painted, dark, vignette)

    out = Path(args.out)
    if not out.is_absolute():
        out = ROOT / out
    out.parent.mkdir(parents=True, exist_ok=True)
    painted.convert("RGB").save(out, quality=90)
    print("wrote", out)


if __name__ == "__main__":
    main()
