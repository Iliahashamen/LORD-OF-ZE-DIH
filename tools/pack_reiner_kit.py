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
    "tree": "buildings/tree_05.png",
    "treeSmall": "buildings/tree_08.png",
    "ladder": "props/ladder.png",
    "banner": "props/banner_blue.png",
    "bannerEnemy": "props/banner_red.png",
    "wheat": "ground/wheat_field_tile.png",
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


def grass_tile() -> Image.Image:
    im = Image.new("RGBA", (128, 128), (78, 92, 52, 255))
    draw = ImageDraw.Draw(im)
    for y in range(0, 128, 3):
        shade = 70 + (y * 3) % 18
        draw.line((0, y, 128, y + 1), fill=(shade, shade + 16, 46, 255))
    for i in range(180):
        x = (i * 37) % 128
        y = (i * 53) % 128
        draw.point((x, y), fill=(92, 108, 58, 255))
    return im.filter(ImageFilter.GaussianBlur(radius=0.4))


def dirt_tile() -> Image.Image:
    im = Image.new("RGBA", (128, 128), (112, 92, 64, 255))
    draw = ImageDraw.Draw(im)
    for y in range(0, 128, 4):
        draw.line((0, y, 128, y), fill=(124, 102, 70, 255))
    return im.filter(ImageFilter.GaussianBlur(radius=0.5))


def pack_atlas(items: dict[str, Image.Image]) -> tuple[Image.Image, dict]:
    pad = 2
    x = pad
    y = pad
    row_h = 0
    width = 1024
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
            save_webp(sheet, OUT / "units" / f"{dest_name}.webp", 80)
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
        images[name] = im
    images["grass"] = grass_tile()
    images["dirt"] = dirt_tile()
    atlas, placements = pack_atlas(images)
    save_webp(atlas, OUT / "atlas.webp", 84)
    (OUT / "atlas.json").write_text(json.dumps({"image": "atlas.webp", "frames": placements}, indent=2))

    manifest = {
        "kit": "reiner",
        "root": "reiner",
        "filter": "linear",
        "maxSourceScale": 1,
        "atlas": "atlas.json",
        "units": unit_manifest,
        "terrain": {"grass": "grass", "dirt": "dirt", "wheat": "wheat"},
        "props": {
            "wall": "wall",
            "tower": "tower",
            "gate": "gate",
            "gateOpen": "gateOpen",
            "house": "house",
            "houseB": "houseB",
            "houseC": "houseC",
            "tree": "tree",
            "treeSmall": "treeSmall",
            "ladder": "ladder",
            "banner": "banner",
            "bannerEnemy": "bannerEnemy",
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
