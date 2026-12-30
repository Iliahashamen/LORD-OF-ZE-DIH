#!/usr/bin/env python3
"""Pack the used Reiner battle sprites into public/assets/battle/reiner.

Swap kits later by changing manifest.json root and keeping the same relative files.
"""

from __future__ import annotations

import json
import shutil
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
KIT = Path("/tmp/lozd-clean/clean")
OUT = ROOT / "public/assets/battle/reiner"

UNITS = {
    "player.warrior": "units/knight_blue/knight_blue_blue",
    "player.archer": "units/archer_blue/archer_blue_blue",
    "player.lancer": "units/cavalry/cavalry_neutral",
    "player.monk": "units/healer_monk/healer_monk_neutral",
    "player.pawn": "units/soldier/soldier_blue",
    "player.hero": "units/hero_barbarian_king/hero_barbarian_king_neutral",
    "player.boss": "units/knight_blue/knight_blue_blue",
    "enemy.warrior": "units/knight_red/knight_red_red",
    "enemy.archer": "units/archer_red/archer_red_red",
    "enemy.lancer": "units/cavalry/cavalry_neutral",
    "enemy.monk": "units/healer_monk/healer_monk_neutral",
    "enemy.pawn": "units/orc/orc_neutral",
    "enemy.hero": "units/swordsman_red/swordsman_red_neutral",
    "enemy.boss": "units/orc/orc_neutral",
}

PROPS = {
    "wall": "walls/wall_segment.png",
    "tower": "walls/wall_tower.png",
    "gate": "walls/gatehouse_closed.png",
    "gateOpen": "walls/gatehouse_open.png",
    "house": "buildings/house_halftimber_gable.png",
    "houseB": "buildings/house_halftimber_front_b.png",
    "houseC": "buildings/house_halftimber_front_c.png",
    "farmhouse": "buildings/farmhouse.png",
    "hut": "buildings/hut.png",
    "storehouse": "buildings/storehouse_front.png",
    "tree": "buildings/tree_05.png",
    "treeB": "buildings/tree_11.png",
    "treeC": "buildings/tree_14.png",
    "treeSmall": "buildings/tree_08.png",
    "bush": "buildings/tree_02.png",
    "ladder": "props/ladder.png",
    "banner": "props/banner_blue.png",
    "bannerEnemy": "props/banner_red.png",
    "wheat": "ground/wheat_field_tile.png",
}

PORTRAITS = {
    "hero": ("units/hero_barbarian_king/hero_barbarian_king_neutral", "idle_s"),
    "warrior": ("units/knight_blue/knight_blue_blue", "idle_s"),
    "archer": ("units/archer_blue/archer_blue_blue", "idle_s"),
    "lancer": ("units/cavalry/cavalry_neutral", "idle_s"),
    "monk": ("units/healer_monk/healer_monk_neutral", "idle"),
    "pawn": ("units/soldier/soldier_blue", "walk_s"),
    "boss": ("units/orc/orc_neutral", "idle_s"),
}


def save_webp(im: Image.Image, path: Path, quality: int = 82) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, "WEBP", quality=quality, method=6)


USED_PREFIXES = ("idle", "walk_", "attack", "hit_", "death_", "heal_")


def used_animations(animations: dict) -> dict:
    kept = {}
    for name, clip in animations.items():
        if name.startswith("idle_eat"):
            continue
        if name == "idle" or name.startswith(USED_PREFIXES):
            kept[name] = clip
    return kept


def compact_sheet(image: Image.Image, animations: dict, frame_w: int, frame_h: int) -> tuple[Image.Image, dict]:
    """Keep only the clips the battle plays, packed into a tight grid."""
    keys = []
    seen = set()
    for clip in animations.values():
        for frame in clip["frames"]:
            key = (frame["x"], frame["y"], frame["w"], frame["h"])
            if key not in seen:
                seen.add(key)
                keys.append(key)
    max_dim = 4096
    cols = max(1, min(len(keys), max_dim // max(1, frame_w)))
    rows = (len(keys) + cols - 1) // cols
    while rows * frame_h > max_dim and cols < len(keys):
        cols += 1
        rows = (len(keys) + cols - 1) // cols
    sheet = Image.new("RGBA", (cols * frame_w, rows * frame_h), (0, 0, 0, 0))
    placed = {}
    for index, key in enumerate(keys):
        x, y, w, h = key
        dx = (index % cols) * frame_w
        dy = (index // cols) * frame_h
        sheet.paste(image.crop((x, y, x + w, y + h)), (dx, dy))
        placed[key] = {"x": dx, "y": dy, "w": w, "h": h}
    packed = {}
    for name, clip in animations.items():
        packed[name] = {
            "fps": clip["fps"],
            "loop": clip["loop"],
            "frames": [placed[(frame["x"], frame["y"], frame["w"], frame["h"])] for frame in clip["frames"]],
        }
    return sheet, packed


def knock_magenta(im: Image.Image) -> Image.Image:
    im = im.convert("RGBA")
    pixels = []
    data = im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata()
    for r, g, b, a in data:
        if r > 180 and b > 180 and g < 90:
            pixels.append((r, g, b, 0))
        else:
            pixels.append((r, g, b, a))
    im.putdata(pixels)
    bbox = im.getbbox()
    return im.crop(bbox) if bbox else im


def tint_gate_roof(im: Image.Image) -> Image.Image:
    """Pull the orange gatehouse tiles down toward muted brown."""
    im = im.convert("RGBA")
    pixels = []
    data = im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata()
    for r, g, b, a in data:
        if a >= 16 and r > 130 and g > 60 and b < 120 and r > g + 18 and g > b:
            pixels.append((int(r * 0.62 + 48), int(g * 0.52 + 32), int(b * 0.48 + 24), a))
        else:
            pixels.append((r, g, b, a))
    im.putdata(pixels)
    return im


def _hash(x: int, y: int, seed: int) -> float:
    n = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
    return (n & 0xFFFFFF) / 0xFFFFFF


def grass_tile(seed: int = 3, size: int = 128) -> Image.Image:
    im = Image.new("RGBA", (size, size), (74, 86, 52, 255))
    px = im.load()
    for y in range(size):
        for x in range(size):
            n = 0.55 * _hash(x // 3, y // 3, seed) + 0.3 * _hash(x // 7, y // 7, seed + 9) + 0.15 * _hash(x, y, seed + 21)
            r = int(62 + n * 28)
            g = int(74 + n * 26)
            b = int(42 + n * 16)
            px[x, y] = (r, g, b, 255)
    return im.filter(ImageFilter.GaussianBlur(radius=0.6))


def dirt_tile(size: int = 128) -> Image.Image:
    im = Image.new("RGBA", (size, size), (112, 92, 64, 255))
    px = im.load()
    for y in range(size):
        for x in range(size):
            n = _hash(x // 2, y // 2, 17)
            px[x, y] = (int(98 + n * 28), int(80 + n * 22), int(54 + n * 16), 255)
    return im.filter(ImageFilter.GaussianBlur(radius=0.7))


def _feather(tile: Image.Image, radius: int = 14) -> Image.Image:
    tile = tile.convert("RGBA")
    mask = Image.new("L", tile.size, 0)
    draw = ImageDraw.Draw(mask)
    draw.rectangle((radius, radius, tile.width - radius, tile.height - radius), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(radius=radius))
    tile.putalpha(mask)
    return tile


def wheat_patch() -> Image.Image:
    src = Image.open(KIT / "ground/wheat_field_tile.png").convert("RGBA")
    canvas = Image.new("RGBA", (320, 240), (0, 0, 0, 0))
    placements = [(18, 28, 118), (108, 10, 126), (196, 34, 112), (52, 108, 122), (148, 96, 130), (214, 118, 108)]
    for ox, oy, size in placements:
        tile = _feather(src.resize((size, size), Image.Resampling.LANCZOS), 18)
        canvas.alpha_composite(tile, (ox, oy))
    mask = Image.new("L", canvas.size, 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((16, 18, 304, 224), fill=255)
    draw.ellipse((4, 70, 90, 190), fill=220)
    draw.ellipse((230, 40, 318, 170), fill=210)
    mask = mask.filter(ImageFilter.GaussianBlur(radius=18))
    alpha = canvas.getchannel("A")
    canvas.putalpha(Image.fromarray(__import__("numpy").minimum(
        __import__("numpy").array(alpha),
        __import__("numpy").array(mask),
    )))
    return canvas


def fence_sprite() -> Image.Image:
    im = Image.new("RGBA", (96, 42), (0, 0, 0, 0))
    draw = ImageDraw.Draw(im)
    wood = (112, 86, 54, 255)
    dark = (78, 58, 36, 255)
    for x in (8, 46, 84):
        draw.rectangle((x, 6, x + 6, 40), fill=dark)
        draw.rectangle((x + 1, 7, x + 5, 39), fill=wood)
    draw.rectangle((6, 14, 90, 19), fill=wood)
    draw.rectangle((6, 26, 90, 31), fill=wood)
    return im


def stone_panel(size: int = 128) -> Image.Image:
    im = Image.new("RGBA", (size, size), (62, 58, 52, 255))
    px = im.load()
    for y in range(size):
        for x in range(size):
            n = _hash(x // 2, y // 2, 41)
            v = int(52 + n * 22)
            px[x, y] = (v, v - 3, v - 8, 255)
    return im.filter(ImageFilter.GaussianBlur(radius=0.4))


def mute_portrait(im: Image.Image) -> Image.Image:
    from PIL import ImageEnhance, ImageOps

    im = im.convert("RGBA")
    rgb = ImageEnhance.Color(im.convert("RGB")).enhance(0.62)
    rgb = ImageEnhance.Brightness(rgb).enhance(0.9)
    muted = ImageOps.colorize(ImageOps.grayscale(rgb), black="#2a241c", white="#d8cbb0")
    out = Image.blend(rgb, muted, 0.28).convert("RGBA")
    out.putalpha(im.getchannel("A"))
    return out


def mute_unit_sheet(im: Image.Image) -> Image.Image:
    """Pull saturated Reiner unit colors toward the muted battle palette."""
    from PIL import ImageEnhance, ImageOps

    im = im.convert("RGBA")
    rgb = ImageEnhance.Color(im.convert("RGB")).enhance(0.58)
    rgb = ImageEnhance.Brightness(rgb).enhance(0.92)
    muted = ImageOps.colorize(ImageOps.grayscale(rgb), black="#2a241c", white="#d8cbb0")
    out = Image.blend(rgb, muted, 0.22).convert("RGBA")
    out.putalpha(im.getchannel("A"))
    return out


def crop_portrait(stem: str, clip_name: str) -> Image.Image:
    packed = ROOT / "public/assets/battle/reiner/units"
    packed_json = packed / f"{Path(stem).name}.json"
    if packed_json.exists():
        meta = json.loads(packed_json.read_text())
        image = Image.open(packed / meta["image"]).convert("RGBA")
    else:
        meta = json.loads((KIT / f"{stem}.json").read_text())
        image = Image.open((KIT / stem).parent / meta["image"]).convert("RGBA")
    clip = meta["animations"].get(clip_name) or next(iter(meta["animations"].values()))
    frame = clip["frames"][0]
    crop = image.crop((frame["x"], frame["y"], frame["x"] + frame["w"], frame["y"] + frame["h"]))
    bbox = crop.getbbox() or (0, 0, crop.width, crop.height)
    figure = crop.crop(bbox)
    if "cavalry" in stem:
        rider_w = max(18, int(figure.width * 0.42))
        left = max(0, (figure.width - rider_w) // 2 - 2)
        figure = figure.crop((left, 0, min(figure.width, left + rider_w), figure.height))
    bust = mute_portrait(figure.crop((0, 0, figure.width, max(18, int(figure.height * 0.58)))))
    canvas = Image.new("RGBA", (160, 160), (42, 38, 32, 255))
    scale = min(142 / bust.width, 138 / bust.height)
    sized = bust.resize((max(1, int(bust.width * scale)), max(1, int(bust.height * scale))), Image.Resampling.LANCZOS)
    canvas.alpha_composite(sized, ((160 - sized.width) // 2, 160 - sized.height - 6))
    return canvas


def pack_atlas(items: dict[str, Image.Image]) -> tuple[Image.Image, dict]:
    pad = 2
    x = pad
    y = pad
    row_h = 0
    width = 2048
    placements: dict[str, dict] = {}
    for name, im in items.items():
        if x + im.width + pad > width:
            x = pad
            y += row_h + pad
            row_h = 0
        placements[name] = {"x": x, "y": y, "w": im.width, "h": im.height}
        x += im.width + pad
        row_h = max(row_h, im.height)
    height = y + row_h + pad
    atlas = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    for name, im in items.items():
        spot = placements[name]
        atlas.paste(im, (spot["x"], spot["y"]), im)
    return atlas, placements


def main() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)

    unit_manifest: dict[str, str] = {}
    copied: dict[str, str] = {}
    for key, stem in UNITS.items():
        src_json = KIT / f"{stem}.json"
        meta = json.loads(src_json.read_text())
        src_png = (KIT / stem).parent / meta["image"]
        dest_name = Path(stem).name
        if dest_name not in copied:
            image = Image.open(src_png).convert("RGBA")
            animations = used_animations(meta["animations"])
            sheet, packed_anims = compact_sheet(image, animations, meta["frame_w"], meta["frame_h"])
            save_webp(mute_unit_sheet(sheet), OUT / "units" / f"{dest_name}.webp", 80)
            packed = {
                "image": f"{dest_name}.webp",
                "frameW": meta["frame_w"],
                "frameH": meta["frame_h"],
                "animations": packed_anims,
            }
            (OUT / "units" / f"{dest_name}.json").write_text(json.dumps(packed, separators=(",", ":")))
            copied[dest_name] = f"units/{dest_name}.json"
        unit_manifest[key] = copied[dest_name]

    images: dict[str, Image.Image] = {}
    for name, rel in PROPS.items():
        im = Image.open(KIT / rel).convert("RGBA")
        if name in {"gate", "gateOpen"}:
            im = tint_gate_roof(im)
        if name in {"farmhouse", "hut", "storehouse", "house", "houseB", "houseC", "tree", "treeB", "treeC", "treeSmall", "bush", "wall", "tower"}:
            im = knock_magenta(im)
        images[name] = im
    images["grass"] = grass_tile(3)
    images["grassB"] = grass_tile(19)
    images["grassC"] = grass_tile(41)
    images["dirt"] = dirt_tile()
    images["wheatPatch"] = wheat_patch()
    images["fence"] = fence_sprite()
    images["stone"] = stone_panel()
    atlas, placements = pack_atlas(images)
    save_webp(atlas, OUT / "atlas.webp", 84)
    (OUT / "atlas.json").write_text(json.dumps({"image": "atlas.webp", "frames": placements}, indent=2))

    portrait_dir = ROOT / "public/assets/battle/portraits"
    portrait_dir.mkdir(parents=True, exist_ok=True)
    for name, (stem, clip) in PORTRAITS.items():
        crop_portrait(stem, clip).save(portrait_dir / f"{name}.png")
    stone_panel(192).save(ROOT / "public/assets/battle/ui-stone.png")

    manifest = {
        "kit": "reiner",
        "root": "reiner",
        "filter": "linear",
        "maxSourceScale": 1,
        "atlas": "atlas.json",
        "units": unit_manifest,
        "terrain": {"grass": "grass", "grassB": "grassB", "grassC": "grassC", "dirt": "dirt", "wheat": "wheat", "wheatPatch": "wheatPatch"},
        "props": {
            "wall": "wall",
            "tower": "tower",
            "gate": "gate",
            "gateOpen": "gateOpen",
            "house": "house",
            "houseB": "houseB",
            "houseC": "houseC",
            "farmhouse": "farmhouse",
            "hut": "hut",
            "storehouse": "storehouse",
            "tree": "tree",
            "treeB": "treeB",
            "treeC": "treeC",
            "treeSmall": "treeSmall",
            "bush": "bush",
            "fence": "fence",
            "ladder": "ladder",
            "banner": "banner",
            "bannerEnemy": "bannerEnemy",
            "stone": "stone",
        },
    }
    (ROOT / "public/assets/battle/manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    old = ROOT / "public/assets/battle/wesnoth-soft"
    if old.exists():
        shutil.rmtree(old)
    total = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file())
    print(f"packed {len(copied)} unit sheets, atlas {atlas.size}, {total / 1024:.0f} KB")


if __name__ == "__main__":
    main()
