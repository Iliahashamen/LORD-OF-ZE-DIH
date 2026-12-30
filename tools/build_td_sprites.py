#!/usr/bin/env python3
"""Export battle sprites at the Larchrow 16 px / 2x scale into public/assets/td."""

from __future__ import annotations

import json
from pathlib import Path

from PIL import Image

ROOT = Path("/agent/repos/LORD-OF-ZE-DIH/public/assets/td")
ITCH = Path("/tmp/itch/itch")
CHARS = ITCH / "larchrow-larchrow-16x16-characters-monsters/extracted/larchrow-16x16-characters-monsters/PNG"
TILES = ITCH / "larchrow-larchrow-16x16-overworld/extracted/larchrow-16x16-overworld/Tiles"
SNOW = ITCH / "larchrow-larchrow-16x16-snow-ice-tileset/extracted/larchrow-16x16-snow-ice-tileset/Tiles"
PALETTE_HEX = ITCH / "larchrow-larchrow-16x16-overworld/extracted/larchrow-16x16-overworld/Palette/larchrow32.hex"
SCALE = 2


def load_palette() -> list[tuple[int, int, int]]:
    colors: list[tuple[int, int, int]] = []
    for line in PALETTE_HEX.read_text().splitlines():
        line = line.strip()
        if len(line) == 6:
            colors.append(tuple(int(line[i : i + 2], 16) for i in (0, 2, 4)))
    return colors


PALETTE = load_palette()


def nearest(rgb: tuple[int, int, int]) -> tuple[int, int, int]:
    best = PALETTE[0]
    best_d = 1e9
    r, g, b = rgb
    for pr, pg, pb in PALETTE:
        d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2
        if d < best_d:
            best_d = d
            best = (pr, pg, pb)
    return best


def quantize(im: Image.Image) -> Image.Image:
    im = im.convert("RGBA")
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a < 16:
                px[x, y] = (0, 0, 0, 0)
            else:
                nr, ng, nb = nearest((r, g, b))
                px[x, y] = (nr, ng, nb, 255 if a > 200 else a)
    return im


def scale2(im: Image.Image) -> Image.Image:
    return im.resize((im.width * SCALE, im.height * SCALE), Image.NEAREST)


def strip_frames(path: Path, frame: int = 16) -> list[Image.Image]:
    sheet = quantize(Image.open(path))
    frames = []
    for i in range(sheet.width // frame):
        frames.append(sheet.crop((i * frame, 0, i * frame + frame, frame)))
    return frames


def write_strip(frames: list[Image.Image], dest: Path, scale: int = SCALE) -> tuple[int, int, int]:
    scaled = [fr.resize((fr.width * scale, fr.height * scale), Image.NEAREST) for fr in frames]
    w, h = scaled[0].size
    sheet = Image.new("RGBA", (w * len(scaled), h), (0, 0, 0, 0))
    for i, fr in enumerate(scaled):
        sheet.paste(fr, (i * w, 0), fr)
    dest.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(dest)
    return w, h, len(scaled)


def tile(name: str, folder: Path = TILES) -> Image.Image:
    return quantize(Image.open(folder / name))


def paste(dst: Image.Image, src: Image.Image, x: int, y: int) -> None:
    dst.alpha_composite(src, (x, y))


def tower_sprite(kind: str, faction: str, level: int) -> Image.Image:
    if kind == "barracks":
        canvas = Image.new("RGBA", (64, 48), (0, 0, 0, 0))
        for row in range(3):
            for col in range(4):
                paste(canvas, tile(f"cabin_facade_{row}{col}.png", SNOW), col * 16, row * 16)
    elif level == 1:
        canvas = Image.new("RGBA", (32, 48), (0, 0, 0, 0))
        paste(canvas, tile("dungeon_tower_top.png"), 8, 8)
        paste(canvas, tile("dungeon_tower_bottom.png"), 8, 24)
        if kind == "magic":
            paste(canvas, tile("dungeon_tower_top_f1.png"), 8, 8)
    else:
        canvas = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
        for row in range(3):
            for col in range(3):
                paste(canvas, tile(f"castle_{row}{col}.png"), col * 16, row * 16)
        if kind == "ranged" or level >= 4:
            paste(canvas, tile("banner_m.png"), 16, 16)
        if kind == "magic":
            paste(canvas, tile("dungeon_tower_top_f2.png"), 16, 0)
    if faction == "orcs":
        px = canvas.load()
        for y in range(canvas.height):
            for x in range(canvas.width):
                r, g, b, a = px[x, y]
                if a < 16:
                    continue
                px[x, y] = (*nearest((min(255, r + 18), max(0, g - 8), max(0, b - 12))), a)
    return scale2(canvas)


def main() -> None:
    sprites: dict[str, dict] = {}
    sheets: dict[str, dict] = {}

    units = {
        ("humans", "infantry"): CHARS / "heroes/guard/guard_walk_down.png",
        ("humans", "runner"): CHARS / "heroes/rogue/rogue_walk_down.png",
        ("humans", "brute"): CHARS / "heroes/knight/knight_walk_down.png",
        ("humans", "siege"): CHARS / "monsters/golem/golem_move.png",
        ("humans", "flyer"): CHARS / "monsters/bat/bat_move.png",
        ("humans", "boss"): CHARS / "monsters/golem/golem_move.png",
        ("humans", "tyrant"): CHARS / "monsters/skeleton/skeleton_walk_down.png",
        ("orcs", "infantry"): CHARS / "monsters/goblin/goblin_walk_down.png",
        ("orcs", "runner"): CHARS / "monsters/wolf/wolf_move_right.png",
        ("orcs", "brute"): CHARS / "monsters/skeleton/skeleton_walk_down.png",
        ("orcs", "siege"): CHARS / "monsters/golem/golem_move.png",
        ("orcs", "flyer"): CHARS / "monsters/ghost/ghost_move_right.png",
        ("orcs", "boss"): CHARS / "monsters/golem/golem_move.png",
        ("orcs", "tyrant"): CHARS / "monsters/skeleton/skeleton_walk_down.png",
    }
    for (faction, kind), path in units.items():
        scale = 4 if kind in {"boss", "tyrant"} else 3
        dest = ROOT / "units" / f"{faction}-{kind}-walk.png"
        w, h, frames = write_strip(strip_frames(path), dest, scale)
        sheets[f"unit.{faction}.{kind}.walk"] = {
            "file": f"units/{faction}-{kind}-walk.png",
            "frameW": w,
            "frameH": h,
            "frames": frames,
            "fps": 8,
            "anchor": [0.5, 0.92],
        }

    heroes = {
        "hero.humans.kingpupsik.idle": CHARS / "heroes/knight/knight_idle_down.png",
        "hero.orcs.zazibazazi.idle": CHARS / "heroes/mage/mage_idle_down.png",
    }
    for key, path in heroes.items():
        faction = "humans" if "humans" in key else "orcs"
        dest = ROOT / "units" / f"{faction}-hero-idle.png"
        w, h, frames = write_strip(strip_frames(path), dest, 3)
        sheets[key] = {
            "file": f"units/{faction}-hero-idle.png",
            "frameW": w,
            "frameH": h,
            "frames": frames,
            "fps": 4,
            "anchor": [0.5, 0.92],
        }

    soldiers = {
        "humans": CHARS / "heroes/guard/guard_idle_down.png",
        "orcs": CHARS / "monsters/goblin/goblin_idle_down.png",
    }
    for faction, path in soldiers.items():
        frame = strip_frames(path)[0].resize((48, 48), Image.NEAREST)
        dest = ROOT / "units" / f"{faction}-soldier.png"
        dest.parent.mkdir(parents=True, exist_ok=True)
        frame.save(dest)
        sprites[f"tower.{faction}.barracks.soldier"] = {
            "file": f"units/{faction}-soldier.png",
            "w": frame.width,
            "h": frame.height,
            "anchor": [0.5, 0.92],
        }

    for faction in ("humans", "orcs"):
        for line in ("ranged", "barracks", "magic", "artillery"):
            for level in (1, 2, 3, 4):
                im = tower_sprite(line, faction, level)
                dest = ROOT / "towers" / f"{faction}-{line}-{level}.png"
                dest.parent.mkdir(parents=True, exist_ok=True)
                im.save(dest)
                sprites[f"tower.{faction}.{line}.{level}"] = {
                    "file": f"towers/{faction}-{line}-{level}.png",
                    "w": im.width,
                    "h": im.height,
                    "anchor": [0.5, 0.92],
                }

    manifest = {
        "version": 1,
        "sprites": sprites,
        "sheets": sheets,
        "maps": {},
        "tilemaps": {
            "map.battle.rizhon.farms": "maps/rizhon-farms.json",
            "map.battle.telka.farms": "maps/telka-farms.json",
        },
    }
    (ROOT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(f"sprites {len(sprites)} sheets {len(sheets)}")


if __name__ == "__main__":
    main()
