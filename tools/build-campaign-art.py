#!/usr/bin/env python3
"""Build RIZHON campaign sprites from Reiner's pre-rendered town kit."""

from __future__ import annotations

import argparse
import json
import tarfile
from pathlib import Path

import numpy as np
from PIL import Image


KIT_TGZ = Path("/cursor/stores/bot/lozd-art/wesnoth-clean.tgz")
KIT_FALLBACK = Path("/tmp/lozd-reiner/clean")


def open_png(path: Path) -> Image.Image:
    return Image.open(path).convert("RGBA")


def grade(image: Image.Image, sat: float = 0.78, warm: float = 1.0, contrast: float = 0.96) -> Image.Image:
    arr = np.array(image).astype(np.float32)
    rgb = arr[..., :3]
    luma = (0.3 * rgb[..., 0] + 0.59 * rgb[..., 1] + 0.11 * rgb[..., 2])[..., None]
    rgb = luma + (rgb - luma) * sat
    rgb[..., 0] *= 1 + 0.05 * warm
    rgb[..., 1] *= 1 + 0.01 * warm
    rgb[..., 2] *= 1 - 0.07 * warm
    rgb = (rgb - 128) * contrast + 128
    arr[..., :3] = np.clip(rgb, 0, 255)
    return Image.fromarray(arr.astype(np.uint8), "RGBA")


def scale_to_height(image: Image.Image, height: int) -> Image.Image:
    width = max(1, round(image.width * (height / image.height)))
    return image.resize((width, height), Image.Resampling.LANCZOS)


def trim(image: Image.Image, pad: int = 2) -> Image.Image:
    bbox = image.getbbox()
    if not bbox:
        return image
    left, top, right, bottom = bbox
    left = max(0, left - pad)
    top = max(0, top - pad)
    right = min(image.width, right + pad)
    bottom = min(image.height, bottom + pad)
    return image.crop((left, top, right, bottom))


def canvas(width: int, height: int) -> Image.Image:
    return Image.new("RGBA", (width, height), (0, 0, 0, 0))


def paste(base: Image.Image, sprite: Image.Image, x: int, y: int) -> None:
    layer = canvas(base.width, base.height)
    layer.alpha_composite(sprite, (max(0, x), max(0, y)))
    base.alpha_composite(layer)


def noise(width: int, height: int, scale: int, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    small = rng.random((max(2, height // scale), max(2, width // scale)))
    image = Image.fromarray((small * 255).astype(np.uint8)).resize((width, height), Image.Resampling.BICUBIC)
    return np.array(image).astype(np.float32) / 255


def make_seamless(image: Image.Image, band: int = 12) -> Image.Image:
    arr = np.array(image).astype(np.float32)
    out = arr.copy()
    height, width = arr.shape[:2]
    for i in range(band):
        t = i / band
        mix_x = (arr[:, i] + arr[:, width - 1 - i]) * 0.5
        out[:, i] = mix_x * (1 - t) + arr[:, i] * t
        out[:, width - 1 - i] = mix_x * (1 - t) + arr[:, width - 1 - i] * t
        mix_y = (arr[i, :] + arr[height - 1 - i, :]) * 0.5
        out[i, :] = mix_y * (1 - t) + arr[i, :] * t
        out[height - 1 - i, :] = mix_y * (1 - t) + arr[height - 1 - i, :] * t
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), image.mode)


def ground_tile(kind: str, seed: int, size: int = 64) -> Image.Image:
    n1 = noise(size, size, 16, seed)
    n2 = noise(size, size, 5, seed + 11)
    n3 = noise(size, size, 2, seed + 23)
    mix = 0.5 * n1 + 0.32 * n2 + 0.18 * n3
    if kind == "grass":
        c0 = np.array([62, 74, 46], dtype=np.float32)
        c1 = np.array([92, 98, 62], dtype=np.float32)
    elif kind == "dirt":
        c0 = np.array([92, 74, 52], dtype=np.float32)
        c1 = np.array([122, 98, 68], dtype=np.float32)
    else:
        c0 = np.array([104, 86, 60], dtype=np.float32)
        c1 = np.array([132, 110, 78], dtype=np.float32)
    rgb = c0 + (c1 - c0) * mix[..., None]
    tile = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB").convert("RGBA")
    return make_seamless(grade(tile, sat=0.9, warm=0.8, contrast=0.98), band=10)


def prepared(path: Path, height: int) -> Image.Image:
    return grade(scale_to_height(open_png(path), height))


def single_tower(path: Path, height: int) -> Image.Image:
    """wall_tower_alt is one round tower plus a wall stub; keep the tower."""
    image = open_png(path)
    crop = image.crop((0, 0, min(104, image.width), image.height))
    return grade(scale_to_height(trim(crop, pad=1), height))


def farmer_strip(sheet: Image.Image, frames: list[dict], height: int) -> Image.Image:
    cells = []
    for frame in frames:
        crop = sheet.crop((frame["x"], frame["y"], frame["x"] + frame["w"], frame["y"] + frame["h"]))
        cells.append(grade(scale_to_height(crop, height)))
    cell_w = max(cell.width for cell in cells)
    strip = canvas(cell_w * len(cells), height)
    for index, cell in enumerate(cells):
        paste(strip, cell, index * cell_w + (cell_w - cell.width) // 2, height - cell.height)
    return strip


def one_ladder(path: Path, height: int) -> Image.Image:
    """ladder.png is a four-frame sheet; keep the first front-facing ladder."""
    image = open_png(path)
    crop = image.crop((2, 0, min(9, image.width), image.height))
    return grade(scale_to_height(trim(crop, pad=1), height))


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


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--kit", default=None)
    parser.add_argument("--out", default="public/assets/campaign")
    args = parser.parse_args()
    kit = resolve_kit(args.kit)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    ground_tile("grass", 3).save(out / "tile-grass.png")
    ground_tile("grass", 19).save(out / "tile-grass-b.png")
    ground_tile("dirt", 7).save(out / "tile-road.png")
    ground_tile("dirt", 29).save(out / "tile-dirt.png")
    wheat = grade(open_png(kit / "ground/wheat_field_tile.png"), sat=0.7, warm=0.85, contrast=0.94)
    wheat_tile = make_seamless(wheat.resize((128, 128), Image.Resampling.LANCZOS), band=22)
    wheat_tile.resize((64, 64), Image.Resampling.LANCZOS).save(out / "tile-field.png")
    make_seamless(wheat.resize((256, 256), Image.Resampling.LANCZOS), band=28).save(out / "field-patch.png")

    house_front = prepared(kit / "buildings/house_halftimber_front_b.png", 112)
    house_slate = prepared(kit / "buildings/house_halftimber_front_c.png", 108)
    house_gable = prepared(kit / "buildings/house_halftimber_gable.png", 110)
    farmhouse = prepared(kit / "buildings/farmhouse.png", 96)
    stable = prepared(kit / "buildings/stable.png", 92)
    store = prepared(kit / "buildings/storehouse_front.png", 88)
    tower = single_tower(kit / "walls/wall_tower_alt.png", 124)
    gate = prepared(kit / "walls/gatehouse_closed.png", 96)
    wall = prepared(kit / "walls/wall_segment.png", 58)
    banner = prepared(kit / "props/banner_blue.png", 64)
    ladder = one_ladder(kit / "props/ladder.png", 58)
    tree = prepared(kit / "buildings/tree_14.png", 78)
    tree_b = prepared(kit / "buildings/tree_08.png", 72)
    tree_c = prepared(kit / "buildings/tree_05.png", 68)
    bush = prepared(kit / "buildings/tree_02.png", 42)
    farmer_sheet = open_png(kit / "units/peasant_farmer/peasant_farmer_neutral.png")
    farmer_json = json.loads((kit / "units/peasant_farmer/peasant_farmer_neutral.json").read_text())
    wheat_patch = wheat.resize((78, 78), Image.Resampling.LANCZOS)

    farm = canvas(170, 124)
    paste(farm, wheat_patch, 78, 38)
    paste(farm, farmhouse, 0, 18)
    trim(farm).save(out / "farm.png")

    market = canvas(176, 118)
    paste(market, store, 4, 18)
    paste(market, ladder, 118, 42)
    trim(market).save(out / "market.png")

    barracks = canvas(176, 128)
    paste(barracks, stable, 0, 22)
    paste(barracks, banner, 132, 8)
    trim(barracks).save(out / "barracks.png")

    trim(tower).save(out / "tower.png")

    keep_house = house_front.resize((max(1, round(house_front.width * 0.78)), max(1, round(house_front.height * 0.78))), Image.Resampling.LANCZOS)
    keep = canvas(214, 156)
    paste(keep, tower, 0, 4)
    paste(keep, tower, 142, 4)
    paste(keep, keep_house, 62, 58)
    trim(keep).save(out / "keep.png")

    farms = canvas(248, 140)
    paste(farms, house_front, 0, 10)
    paste(farms, wheat_patch, 78, 54)
    paste(farms, farmhouse, 118, 34)
    trim(farms).save(out / "district-farms.png")

    hall = canvas(200, 150)
    paste(hall, tower, 0, 8)
    paste(hall, tower, 136, 8)
    paste(hall, wall, 48, 68)
    paste(hall, gate, 52, 40)
    trim(hall).save(out / "district-hall.png")

    banner.save(out / "banner.png")
    house_front.save(out / "house.png")
    house_slate.save(out / "house-stone.png")
    house_gable.save(out / "hut.png")
    house_gable.save(out / "house-gable.png")
    tree.save(out / "tree.png")
    tree_b.save(out / "tree-b.png")
    tree_c.save(out / "tree-c.png")
    bush.save(out / "tree-bush.png")
    for facing in ("s", "e", "w", "n"):
        farmer_strip(farmer_sheet, farmer_json["animations"][f"walk_{facing}"]["frames"], 36).save(out / f"peasant-walk-{facing}.png")

    print("wrote", out)


if __name__ == "__main__":
    main()
