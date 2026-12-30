#!/usr/bin/env python3
"""Build RIZHON campaign sprites from the Wesnoth art kit."""

from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image


def open_png(path: Path) -> Image.Image:
    image = Image.open(path).convert("RGBA")
    return image


def crop_center(image: Image.Image, width: int, height: int) -> Image.Image:
    left = max(0, (image.width - width) // 2)
    top = max(0, (image.height - height) // 2)
    return image.crop((left, top, left + width, top + height))


def square_tile(image: Image.Image, size: int = 64) -> Image.Image:
    cropped = crop_center(image, min(image.width, 54), min(image.height, 54))
    return cropped.resize((size, size), Image.Resampling.NEAREST)


def paste(base: Image.Image, sprite: Image.Image, x: int, y: int) -> None:
    base.alpha_composite(sprite, (x, y))


def wheatify(image: Image.Image) -> Image.Image:
    pixels = image.load()
    out = image.copy()
    dest = out.load()
    for y in range(image.height):
        for x in range(image.width):
            r, g, b, a = pixels[x, y]
            if a < 20:
                dest[x, y] = (r, g, b, a)
                continue
            if g > r + 8 and g > b:
                dest[x, y] = (min(255, int(r * 0.55 + 150)), min(255, int(g * 0.72 + 70)), min(255, int(b * 0.25 + 20)), a)
            else:
                dest[x, y] = (r, g, b, a)
    return out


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


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--kit", default="/tmp/lozd-art/wesnoth-mainline")
    parser.add_argument("--out", default="public/assets/campaign")
    args = parser.parse_args()
    kit = Path(args.kit)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    grass = square_tile(open_png(kit / "terrain/grass/green2.png"))
    grass2 = square_tile(open_png(kit / "terrain/grass/green3.png"))
    field = wheatify(square_tile(open_png(kit / "terrain/embellishments/farm-veg-spring.png")))
    road = square_tile(open_png(kit / "terrain/flat/road.png"))
    grass.save(out / "tile-grass.png")
    grass2.save(out / "tile-grass-b.png")
    field.save(out / "tile-field.png")
    road.save(out / "tile-road.png")

    hut = open_png(kit / "terrain/village/hut.png")
    hut2 = open_png(kit / "terrain/village/hut2.png")
    house = open_png(kit / "terrain/village/human.png")
    stone = open_png(kit / "terrain/village/human-city.png")
    stone2 = open_png(kit / "terrain/village/human-city3.png")
    stone3 = open_png(kit / "terrain/village/human-city4.png")
    tent = open_png(kit / "scenery/tent-fancy-red.png")
    well = open_png(kit / "scenery/well.png")
    mill = open_png(kit / "scenery/windmill-01.png")
    gate = open_png(kit / "scenery/gate-rusty-se.png")
    tower = open_png(kit / "terrain/castle/keep-castle-cw-r.png")
    tower_l = open_png(kit / "terrain/castle/keep-castle-cw-l.png")
    flag = open_png(kit / "flags/flag-1.png")
    crop = wheatify(open_png(kit / "terrain/embellishments/farm-veg-spring.png"))

    farm = canvas(110, 96)
    paste(farm, crop.resize((72, 72), Image.Resampling.NEAREST), 34, 22)
    paste(farm, hut, 0, 18)
    trim(farm).save(out / "farm.png")

    trim(tent).save(out / "market.png")

    barracks = canvas(110, 110)
    paste(barracks, stone, 8, 14)
    paste(barracks, flag.resize((48, 48), Image.Resampling.NEAREST), 58, 0)
    trim(barracks).save(out / "barracks.png")

    trim(tower.resize((96, 136), Image.Resampling.NEAREST)).save(out / "tower.png")

    keep = canvas(150, 150)
    paste(keep, tower_l.resize((70, 100), Image.Resampling.NEAREST), 8, 8)
    paste(keep, tower.resize((70, 100), Image.Resampling.NEAREST), 72, 8)
    paste(keep, stone3, 38, 48)
    trim(keep).save(out / "keep.png")

    farms = canvas(140, 110)
    paste(farms, crop.resize((64, 64), Image.Resampling.NEAREST), 70, 40)
    paste(farms, mill, 8, 8)
    paste(farms, hut2, 48, 28)
    trim(farms).save(out / "district-farms.png")

    hall = canvas(170, 150)
    paste(hall, stone.resize((78, 104), Image.Resampling.NEAREST), 46, 28)
    paste(hall, tower_l.resize((72, 104), Image.Resampling.NEAREST), 2, 8)
    paste(hall, tower.resize((72, 104), Image.Resampling.NEAREST), 96, 8)
    paste(hall, gate.resize((84, 84), Image.Resampling.NEAREST), 42, 58)
    trim(hall).save(out / "district-hall.png")

    trim(flag).save(out / "banner.png")
    trim(well).save(out / "well.png")
    trim(house).save(out / "house.png")
    trim(stone2).save(out / "house-stone.png")
    trim(mill).save(out / "windmill.png")
    trim(hut2).save(out / "hut.png")

    print("wrote", out)


if __name__ == "__main__":
    main()
