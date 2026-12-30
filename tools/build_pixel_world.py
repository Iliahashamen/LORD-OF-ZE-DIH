#!/usr/bin/env python3
"""Normalize pack art to one pixel scale and palette, then build battle and world maps."""

from __future__ import annotations

import json
import math
import os
from PIL import Image, ImageDraw

ROOT = "/agent/repos/LORD-OF-ZE-DIH/public/assets/td"
ITCH = "/tmp/itch/itch"
OW = f"{ITCH}/larchrow-larchrow-16x16-overworld/extracted/larchrow-16x16-overworld/Tiles"
SNOW = f"{ITCH}/larchrow-larchrow-16x16-snow-ice-tileset/extracted/larchrow-16x16-snow-ice-tileset/Tiles"
FOREST = f"{ITCH}/larchrow-larchrow-16x16-forest-swamp-tileset/extracted/larchrow-16x16-forest-swamp-tileset/Tiles"
FX = f"{ITCH}/larchrow-larchrow-16x16-effects-projectiles/extracted/larchrow-16x16-effects-projectiles/Godot4/larchrow_fx/sheets"
PUNY = f"{ITCH}/merchant-shade-16x16-puny-characters/extracted/Puny-Characters/Puny-Characters"
ORC = f"{ITCH}/zenedark-animated-orc-sprites/extracted/Original-Orcs-by-Zenedark/Orc-Common-Sprites/Idle-Sprites/Common-Front-Idle-Sprite Sheet.png"
KING = f"{ITCH}/anemoncreative-pixel-knights-character-sprites/extracted/PixelKnights/sheets/King.png"
TOWERS = f"{ITCH}/codelaboratory-pixel-tower-defenders-asset-pack/extracted/towers.png"
PALETTE_HEX = f"{ITCH}/larchrow-larchrow-16x16-overworld/extracted/larchrow-16x16-overworld/Palette/larchrow32.hex"

OUTLINE = (42, 36, 54, 255)
SHADOW = (28, 24, 36, 90)
SCALE = 2  # 16 px art drawn at 32 px

os.makedirs(f"{ROOT}/maps", exist_ok=True)
os.makedirs(f"{ROOT}/tiles", exist_ok=True)
os.makedirs("/tmp/sheets", exist_ok=True)
os.makedirs("/opt/cursor/artifacts", exist_ok=True)


def load_palette() -> list[tuple[int, int, int]]:
    colors = []
    with open(PALETTE_HEX) as fh:
        for line in fh:
            line = line.strip()
            if len(line) == 6:
                colors.append(tuple(int(line[i : i + 2], 16) for i in (0, 2, 4)))
    return colors


PALETTE = load_palette()


def nearest_color(rgb: tuple[int, int, int]) -> tuple[int, int, int]:
    r, g, b = rgb
    best = PALETTE[0]
    best_d = 1e9
    for pr, pg, pb in PALETTE:
        d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2
        if d < best_d:
            best_d = d
            best = (pr, pg, pb)
    return best


def pixel_scale(im: Image.Image) -> int:
    """Guess the authored pixel size. 1 means native 16 px art."""
    px = im.load()
    w, h = im.size
    for scale in (4, 3, 2):
        if w % scale or h % scale:
            continue
        ok = True
        for y in range(0, h, scale):
            for x in range(0, w, scale):
                sample = px[x, y]
                for oy in range(scale):
                    for ox in range(scale):
                        if px[x + ox, y + oy] != sample:
                            ok = False
                            break
                    if not ok:
                        break
                if not ok:
                    break
            if not ok:
                break
        if ok:
            return scale
    return 1


def quantize(im: Image.Image) -> Image.Image:
    im = im.convert("RGBA")
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a < 16:
                px[x, y] = (0, 0, 0, 0)
            else:
                nr, ng, nb = nearest_color((r, g, b))
                px[x, y] = (nr, ng, nb, 255 if a > 200 else a)
    return im


def outline(im: Image.Image) -> Image.Image:
    im = im.convert("RGBA")
    src = im.load()
    out = im.copy()
    dst = out.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            if src[x, y][3] >= 16:
                continue
            for ox, oy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + ox, y + oy
                if 0 <= nx < w and 0 <= ny < h and src[nx, ny][3] >= 16:
                    dst[x, y] = OUTLINE
                    break
    return out


def normalize(im: Image.Image, add_outline: bool = True) -> Image.Image | None:
    im = im.convert("RGBA")
    scale = pixel_scale(im)
    if scale > 1:
        im = im.resize((im.width // scale, im.height // scale), Image.NEAREST)
    im = quantize(im)
    if add_outline:
        im = outline(im)
    colors = {p[:3] for p in im.get_flattened_data() if p[3] >= 16}
    if len(colors) > 32:
        return None
    # Keep 16 px art and assembled multi-tile props. Reject larger off-grid sprites.
    if max(im.size) > 64:
        return None
    return im


def load_tile(folder: str, name: str) -> Image.Image:
    path = os.path.join(folder, name if name.endswith(".png") else f"{name}.png")
    im = Image.open(path).convert("RGBA")
    fixed = normalize(im, add_outline=False)
    if fixed is None:
        raise RuntimeError(f"rejected {path}")
    return fixed


def paste(dst: Image.Image, src: Image.Image, x: int, y: int) -> None:
    dst.alpha_composite(src, (int(x), int(y)))


def shadow_under(dst: Image.Image, x: int, y: int, w: int) -> None:
    overlay = Image.new("RGBA", dst.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    draw.ellipse((x, y, x + w, y + max(4, w // 3)), fill=SHADOW)
    dst.alpha_composite(overlay)


def stamp_block(dst: Image.Image, tiles: list[Image.Image], x: int, y: int, cols: int) -> None:
    for i, tile in enumerate(tiles):
        paste(dst, tile, x + (i % cols) * 16, y + (i // cols) * 16)


def pine(folder: str = SNOW) -> Image.Image:
    parts = [load_tile(folder, f"pine_tall_{r}{c}") for r in range(3) for c in range(2)]
    im = Image.new("RGBA", (32, 48), (0, 0, 0, 0))
    stamp_block(im, parts, 0, 0, 2)
    return im


def cabin() -> Image.Image:
    parts = [load_tile(SNOW, f"cabin_facade_{r}{c}") for r in range(3) for c in range(4)]
    im = Image.new("RGBA", (64, 48), (0, 0, 0, 0))
    stamp_block(im, parts, 0, 0, 4)
    return im


def forest_pine() -> Image.Image:
    parts = [load_tile(FOREST, f"tree_pine_{r}{c}") for r in range(3) for c in range(2)]
    im = Image.new("RGBA", (32, 48), (0, 0, 0, 0))
    stamp_block(im, parts, 0, 0, 2)
    return im


def in_grid(grid: list[list[bool]], x: int, y: int) -> bool:
    return 0 <= y < len(grid) and 0 <= x < len(grid[0]) and grid[y][x]


def mask_of(grid: list[list[bool]], x: int, y: int) -> int:
    bit = 0
    if in_grid(grid, x, y - 1):
        bit |= 1
    if in_grid(grid, x + 1, y):
        bit |= 2
    if in_grid(grid, x, y + 1):
        bit |= 4
    if in_grid(grid, x - 1, y):
        bit |= 8
    return bit


def corner_code(grid: list[list[bool]], x: int, y: int) -> int:
    """Wang corner code: TL 1, TR 2, BL 4, BR 8. A corner is set when both edge neighbors match."""
    if not in_grid(grid, x, y):
        return 0
    bit = 0
    if in_grid(grid, x - 1, y) and in_grid(grid, x, y - 1):
        bit |= 1
    if in_grid(grid, x + 1, y) and in_grid(grid, x, y - 1):
        bit |= 2
    if in_grid(grid, x - 1, y) and in_grid(grid, x, y + 1):
        bit |= 4
    if in_grid(grid, x + 1, y) and in_grid(grid, x, y + 1):
        bit |= 8
    return bit


def autotile(folder: str, prefix: str, bit: int) -> Image.Image:
    name = f"{prefix}_{bit:02d}"
    path = os.path.join(folder, f"{name}.png")
    if not os.path.exists(path):
        name = f"{prefix}_15" if bit else f"{prefix}_00"
    return load_tile(folder, name)


def dist_to_polyline(px: float, py: float, path: list[tuple[float, float]]) -> float:
    best = 1e9
    for i in range(len(path) - 1):
        x1, y1 = path[i]
        x2, y2 = path[i + 1]
        dx, dy = x2 - x1, y2 - y1
        length = dx * dx + dy * dy or 1
        t = max(0, min(1, ((px - x1) * dx + (py - y1) * dy) / length))
        best = min(best, math.hypot(px - (x1 + dx * t), py - (y1 + dy * t)))
    return best


def recolor_grass(tile: Image.Image, mode: str) -> Image.Image:
    """Recolor land pixels on a shore or river tile so the bank matches the biome."""
    tile = tile.copy()
    px = tile.load()
    for y in range(tile.height):
        for x in range(tile.width):
            r, g, b, a = px[x, y]
            if a < 16:
                continue
            grass = g > r + 12 and g > b
            sand = r > 150 and g > 120 and b < 190 and r >= g - 8 and g > b + 20
            if mode == "snow":
                water = b > r + 8 and b >= g - 12
                if water:
                    continue
                lit = g > 140 or r > 200
                px[x, y] = (255, 255, 255, a) if lit else (204, 204, 200, a)
                continue
            if not grass and not sand:
                continue
            lit = (g > 100) if grass else (r > 210)
            if mode == "sand":
                px[x, y] = (236, 214, 158, a) if lit else (196, 156, 96, a)
            elif mode == "forest":
                px[x, y] = (46, 92, 42, a) if lit else (28, 58, 32, a)
    return quantize(tile)


def slice_map(im: Image.Image, tw: int, th: int, atlas_path: str, extra_layers: list[dict] | None = None) -> dict:
    cols = im.width // tw
    rows = im.height // th
    unique: dict[bytes, int] = {}
    tiles: list[Image.Image] = []
    data: list[int] = []
    for row in range(rows):
        for col in range(cols):
            tile = im.crop((col * tw, row * th, col * tw + tw, row * th + th))
            key = tile.tobytes()
            gid = unique.get(key)
            if gid is None:
                gid = len(tiles) + 1
                unique[key] = gid
                tiles.append(tile)
            data.append(gid)
    atlas_cols = 32
    atlas_rows = math.ceil(len(tiles) / atlas_cols)
    atlas = Image.new("RGBA", (atlas_cols * tw, atlas_rows * th), (0, 0, 0, 0))
    for i, tile in enumerate(tiles):
        atlas.paste(tile, ((i % atlas_cols) * tw, (i // atlas_cols) * th))
    atlas.save(atlas_path)
    layers = [{
        "type": "tilelayer",
        "name": "ground",
        "width": cols,
        "height": rows,
        "data": data,
    }]
    if extra_layers:
        layers.extend(extra_layers)
    return {
        "width": cols,
        "height": rows,
        "tilewidth": tw,
        "tileheight": th,
        "tilesets": [{
            "firstgid": 1,
            "columns": atlas_cols,
            "tilewidth": tw,
            "tileheight": th,
            "image": os.path.relpath(atlas_path, ROOT),
            "imagewidth": atlas.width,
            "imageheight": atlas.height,
        }],
        "layers": layers,
    }


def road_layer(path: list[tuple[int, int]]) -> dict:
    return {
        "type": "objectgroup",
        "name": "road",
        "objects": [{
            "name": "road",
            "x": path[0][0],
            "y": path[0][1],
            "polyline": [{"x": x - path[0][0], "y": y - path[0][1]} for x, y in path],
        }],
    }


def rect_layer(name: str, rects: list[dict]) -> dict:
    return {"type": "objectgroup", "name": name, "objects": rects}


def build_farms() -> tuple[Image.Image, list[tuple[int, int]], list[dict], list[dict]]:
    # 50x28 tiles at 16 px, later scaled 2x to 1600x896.
    w, h = 50, 28
    canvas = Image.new("RGBA", (w * 16, h * 16), (0, 0, 0, 255))
    snow = [load_tile(SNOW, "floor_snow_deep_0"), load_tile(SNOW, "floor_snow_deep_1")]
    packed = [load_tile(SNOW, "floor_snow_packed_0"), load_tile(SNOW, "floor_snow_packed_1")]
    path = [(x / 2, y / 2) for x, y in [(40, 460), (360, 460), (360, 220), (820, 220), (820, 640), (1540, 640)]]

    lake = [[False] * w for _ in range(h)]
    rim = [[False] * w for _ in range(h)]
    for ty in range(h):
        for tx in range(w):
            if 18 <= tx <= 24 and 16 <= ty <= 22:
                lake[ty][tx] = True
            if ty <= 1 or tx <= 0 or tx >= w - 1 or ty >= h - 2:
                rim[ty][tx] = True

    for ty in range(h):
        for tx in range(w):
            x, y = tx * 16, ty * 16
            if lake[ty][tx]:
                paste(canvas, snow[(tx + ty) % 2], x, y)
                code = corner_code(lake, tx, ty) or 15
                paste(canvas, autotile(SNOW, "pool_ice", code), x, y)
            elif rim[ty][tx]:
                paste(canvas, snow[(tx * 3 + ty) % 2], x, y)
                paste(canvas, autotile(SNOW, "cap_glacier", corner_code(rim, tx, ty) or 15), x, y)
            elif dist_to_polyline(x + 8, y + 8, path) < 12:
                paste(canvas, packed[(tx + ty) % 2], x, y)
            else:
                paste(canvas, snow[(tx * 3 + ty) % 2], x, y)

    # Snow-rock cliffs and a mountain wall give the farm elevation.
    rock_top = load_tile(SNOW, "wall_snowrock_plain_top")
    rock_face = load_tile(SNOW, "wall_snowrock_plain")
    for tx in range(2, w - 2):
        paste(canvas, rock_top, tx * 16, 2 * 16)
        paste(canvas, rock_face, tx * 16, 3 * 16)
        paste(canvas, rock_face, tx * 16, 4 * 16)
    # South-facing shadow under the cliff, light from the north-west.
    shade = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    shade_px = shade.load()
    for y in range(5 * 16, 7 * 16):
        for x in range(2 * 16, (w - 2) * 16):
            shade_px[x, y] = (28, 24, 36, 70 if y < 6 * 16 else 36)
    canvas.alpha_composite(shade)
    for mx in (8, 18, 30, 40):
        block = Image.new("RGBA", (48, 32), (0, 0, 0, 0))
        stamp_block(block, [load_tile(OW, f"mountain_range_{r}{c}") for r in range(2) for c in range(3)], 0, 0, 3)
        shadow_under(canvas, mx * 16 + 4, 5 * 16, 40)
        paste(canvas, block, mx * 16, 72)

    bridge = load_tile(SNOW, "bridge_ice_v")
    for ty in range(16, 23):
        paste(canvas, bridge, 20 * 16, ty * 16)

    tree = pine()
    house = cabin()
    rock_s = load_tile(SNOW, "rock_snow")
    rocks = load_tile(SNOW, "rocks_snow")
    pile = load_tile(SNOW, "snow_pile")
    fence = load_tile(SNOW, "fence_snow_h")
    dead = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    stamp_block(dead, [load_tile(SNOW, f"dead_tree_winter_{r}{c}") for r in range(2) for c in range(2)], 0, 0, 2)

    shadow_under(canvas, 70, 168, 56)
    paste(canvas, house, 64, 118)
    for x in range(48, 160, 16):
        paste(canvas, fence, x, 174)

    spots = [
        (24, 56), (40, 130), (28, 200), (90, 180), (150, 56),
        (200, 80), (250, 52), (300, 90), (360, 56), (430, 80),
        (500, 52), (560, 100), (640, 60), (700, 110), (740, 56),
        (40, 300), (120, 340), (200, 300), (280, 360), (460, 300),
        (540, 340), (620, 300), (700, 360), (740, 280), (180, 400),
        (300, 400), (500, 400), (680, 400),
    ]
    for i, (x, y) in enumerate(spots):
        if dist_to_polyline(x + 16, y + 40, path) < 28:
            continue
        if 280 < x < 400 and 240 < y < 370:
            continue
        shadow_under(canvas, x + 4, y + 40, 24)
        paste(canvas, tree if i % 3 else dead, x, y)

    for x, y in ((110, 150), (240, 160), (480, 180), (600, 200), (90, 250), (700, 250)):
        if dist_to_polyline(x, y, path) < 24:
            continue
        paste(canvas, rocks if x % 40 else rock_s, x, y)
        paste(canvas, pile, x + 18, y + 8)

    scaled = canvas.resize((canvas.width * SCALE, canvas.height * SCALE), Image.NEAREST)
    road = [(int(x * SCALE), int(y * SCALE)) for x, y in path]
    water = [{"x": 18 * 32, "y": 16 * 32, "w": 7 * 32, "h": 7 * 32}]
    nobuild = water + [
        {"x": 0, "y": 0, "w": 1600, "h": 128},
        {"x": 0, "y": 832, "w": 1600, "h": 64},
        {"x": 0, "y": 0, "w": 32, "h": 896},
        {"x": 1568, "y": 0, "w": 32, "h": 896},
    ]
    return scaled, road, water, nobuild


def build_telka_farms() -> tuple[Image.Image, list[tuple[int, int]], list[dict], list[dict]]:
    w, h = 50, 28
    canvas = Image.new("RGBA", (w * 16, h * 16), (0, 0, 0, 255))
    grass = [load_tile(FOREST, "ground_grass_0"), load_tile(FOREST, "ground_grass_1"), load_tile(FOREST, "ground_grass_2")]
    floor = [load_tile(FOREST, "ground_forest_0"), load_tile(FOREST, "ground_forest_1")]
    path = [(x / 2, y / 2) for x, y in [
        (30, 470), (280, 470), (280, 210), (760, 210), (760, 620), (1180, 620), (1180, 340), (1540, 340),
    ]]
    pond = [[False] * w for _ in range(h)]
    woods = [[False] * w for _ in range(h)]
    road_cells = [[False] * w for _ in range(h)]
    for ty in range(h):
        for tx in range(w):
            cx, cy = tx * 16 + 8, ty * 16 + 8
            if 34 <= tx <= 42 and 4 <= ty <= 10:
                pond[ty][tx] = True
            if dist_to_polyline(cx, cy, path) < 12:
                road_cells[ty][tx] = True
            if (tx < 4 or tx > 45 or ty < 3 or ty > 24) and not road_cells[ty][tx]:
                woods[ty][tx] = True

    for ty in range(h):
        for tx in range(w):
            x, y = tx * 16, ty * 16
            paste(canvas, grass[(tx + ty) % 3], x, y)
            if woods[ty][tx]:
                paste(canvas, floor[(tx + ty) % 2], x, y)
            if pond[ty][tx]:
                paste(canvas, autotile(FOREST, "pond", corner_code(pond, tx, ty) or 15), x, y)
            elif road_cells[ty][tx]:
                paste(canvas, autotile(FOREST, "path", corner_code(road_cells, tx, ty) or 15), x, y)

    tree = forest_pine()
    oak = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    # Oak is a 3x3 object in this pack.
    oak_names = [f"tree_oak_{r}{c}" for r in range(3) for c in range(3)]
    stamp_block(oak, [load_tile(FOREST, name) for name in oak_names], 0, 0, 3)
    bush = load_tile(FOREST, "bush_a")
    rock = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    stamp_block(rock, [load_tile(FOREST, f"boulder_moss_{r}{c}") for r in range(2) for c in range(2)], 0, 0, 2)

    spots = [
        (40, 40), (90, 80), (150, 36), (220, 70), (340, 40), (420, 80),
        (520, 36), (640, 70), (700, 40), (40, 200), (120, 250), (200, 300),
        (360, 280), (480, 320), (600, 260), (700, 300), (80, 380), (240, 400),
        (400, 390), (560, 400), (680, 380),
    ]
    for i, (x, y) in enumerate(spots):
        if dist_to_polyline(x + 16, y + 40, path) < 30:
            continue
        if 520 < x < 700 and 40 < y < 180:
            continue
        shadow_under(canvas, x + 4, y + 40, 24)
        paste(canvas, oak if i % 4 == 0 else tree, x, y)
        if i % 3 == 0:
            paste(canvas, bush, x + 28, y + 28)

    paste(canvas, rock, 180, 160)
    paste(canvas, load_tile(FOREST, "bridge_h"), 36 * 16, 8 * 16)
    hill = load_tile(OW, "hills")
    for x, y in ((90, 120), (300, 90), (620, 140), (200, 340), (640, 300)):
        if dist_to_polyline(x, y, path) < 28:
            continue
        shadow_under(canvas, x + 2, y + 12, 18)
        paste(canvas, hill, x, y)

    scaled = canvas.resize((canvas.width * SCALE, canvas.height * SCALE), Image.NEAREST)
    road = [(int(x * SCALE), int(y * SCALE)) for x, y in path]
    water = [{"x": 34 * 32, "y": 4 * 32, "w": 9 * 32, "h": 7 * 32}]
    nobuild = water + [
        {"x": 0, "y": 0, "w": 1600, "h": 64},
        {"x": 0, "y": 832, "w": 1600, "h": 64},
    ]
    return scaled, road, water, nobuild


def land_mask(cols: int, rows: int) -> list[list[bool]]:
    grid = [[False] * cols for _ in range(rows)]
    for y in range(rows):
        for x in range(cols):
            left = 6 + int(2 * math.sin(y * 0.21)) + int(math.sin(y * 0.47))
            right = cols - 7 + int(2 * math.sin(y * 0.18 + 1.2))
            south = 53 + int(2 * math.sin(x * 0.19)) + int(math.sin(x * 0.43))
            north = 2 + (1 if y < 4 and (x < 10 or x > cols - 12) else 0)
            mainland = left <= x <= right and north <= y <= south
            ix, iy = x - 50, y - 62
            island = (ix * ix) / 240 + (iy * iy) / 30 < 1 and y >= 57
            grid[y][x] = mainland or island
    return grid


def biome_for(x: int, y: int) -> str:
    # Wide, noisy edges so snow, forest, grass, desert, and beach blend instead of stacking as bands.
    yy = y + int(3.4 * math.sin(x * 0.11)) + int(2.2 * math.sin(x * 0.27 + 0.8)) + int(1.4 * math.sin(x * 0.53 + y * 0.07))
    if y >= 57:
        return "island"
    if yy < 16:
        return "snow"
    if yy < 29:
        return "forest"
    if yy < 39:
        return "grass"
    if yy < 50:
        return "desert"
    return "beach"


def build_world() -> Image.Image:
    cols, rows = 100, 69  # 1600x1104 at 16 px, 3200x2208 at 2x
    canvas = Image.new("RGBA", (cols * 16, rows * 16), (18, 38, 82, 255))
    land = land_mask(cols, rows)
    sea = [[not land[y][x] for x in range(cols)] for y in range(rows)]
    grass = [load_tile(OW, "grass_0"), load_tile(OW, "grass_1")]

    biome = [[biome_for(x, y) if land[y][x] else "sea" for x in range(cols)] for y in range(rows)]
    regions = {
        name: [[biome[y][x] == name for x in range(cols)] for y in range(rows)]
        for name in ("snow", "forest", "grass", "desert", "beach", "island")
    }

    # Shallow water rings the land. Deep sea sits outside that ring.
    shallow = [[False] * cols for _ in range(rows)]
    deep = [[False] * cols for _ in range(rows)]
    for y in range(rows):
        for x in range(cols):
            if not sea[y][x]:
                continue
            near_land = False
            for oy in range(-2, 3):
                for ox in range(-2, 3):
                    if in_grid(land, x + ox, y + oy):
                        near_land = True
            if near_land:
                shallow[y][x] = True
            else:
                deep[y][x] = True

    towns = [
        ("rizhon", 1600, 280),
        ("telka", 1480, 700),
        ("batyah", 1720, 1120),
        ("amsterdam", 1460, 1540),
        ("bomboklat", 1640, 1960),
    ]
    road_pts = [(x / 2, y / 2) for _, x, y in towns]
    wound = [road_pts[0]]
    for i in range(len(road_pts) - 1):
        x1, y1 = road_pts[i]
        x2, y2 = road_pts[i + 1]
        wound.append((x1 + (18 if i % 2 == 0 else -22), (y1 + y2) / 2))
        wound.append((x2, y2))

    river = []
    rx = 62
    for y in range(8, 56):
        river.append((rx, y))
        target = 62 + int(6 * math.sin(y * 0.22)) + int(3 * math.sin(y * 0.51))
        while rx != target:
            rx += 1 if target > rx else -1
            river.append((rx, y))

    road_cells = [[False] * cols for _ in range(rows)]
    river_cells = [[False] * cols for _ in range(rows)]
    route_cells = [[False] * cols for _ in range(rows)]
    for y in range(rows):
        for x in range(cols):
            # Land roads stop at New Amsterdam. The island is reached by sea route.
            if land[y][x] and y < 54 and dist_to_polyline(x * 16 + 8, y * 16 + 8, wound[:-2]) < 10:
                road_cells[y][x] = True
            if land[y][x] and y >= 57 and abs(x - 51) <= 1 and 60 <= y <= 62:
                road_cells[y][x] = True
            if any(px == x and py == y for px, py in river) and land[y][x]:
                river_cells[y][x] = True
    # Sea route from the desert coast down to the island.
    for y in range(54, 62):
        route_cells[y][52] = True
    for x in range(50, 54):
        route_cells[61][x] = True

    for y in range(rows):
        for x in range(cols):
            px, py = x * 16, y * 16
            if deep[y][x]:
                code = corner_code(deep, x, y)
                paste(canvas, autotile(OW, "deep", code) if code else load_tile(OW, "coast_15"), px, py)
                continue
            if shallow[y][x]:
                code = corner_code(sea, x, y) or 15
                coast = autotile(OW, "coast", code)
                near = biome_for(min(cols - 1, max(0, x)), min(rows - 1, max(0, y - 1 if y else 0)))
                # Recolor grass banks on snow and desert coasts.
                land_biome = "grass"
                for oy in range(-2, 3):
                    for ox in range(-2, 3):
                        if in_grid(land, x + ox, y + oy):
                            land_biome = biome[y + oy][x + ox]
                if land_biome == "snow":
                    coast = recolor_grass(coast, "snow")
                elif land_biome in ("desert", "beach") or (land_biome == "island"):
                    coast = recolor_grass(coast, "sand")
                elif land_biome == "forest":
                    coast = recolor_grass(coast, "forest")
                paste(canvas, coast, px, py)
                continue

            paste(canvas, grass[(x + y) % 2], px, py)
            name = biome[y][x]
            # Forest reads as woodland floor plus stamped trees, not a solid canopy tile.
            if name == "forest":
                paste(canvas, load_tile(OW, "plains_15"), px, py)
                if (x + y) % 2 == 0:
                    paste(canvas, load_tile(OW, "grass_1"), px, py)
                continue
            if name == "beach" or (name == "island" and any(in_grid(sea, x + ox, y + oy) for oy in (-2, -1, 0, 1, 2) for ox in (-2, -1, 0, 1, 2))):
                paste(canvas, load_tile(OW, "sand_15"), px, py)
                continue
            prefix = {"snow": "snow", "grass": "plains", "desert": "sand", "island": "plains"}.get(name)
            if prefix:
                code = corner_code(regions[name], x, y)
                coastal = any(in_grid(sea, x + ox, y + oy) for oy in (-1, 0, 1) for ox in (-1, 0, 1))
                if coastal or code == 15:
                    paste(canvas, autotile(OW, prefix, 15), px, py)
                elif code:
                    # Sand next to beach is still sand, so skip the grass fringe.
                    if name == "desert" and biome[min(rows - 1, y + 1)][x] == "beach":
                        paste(canvas, load_tile(OW, "sand_15"), px, py)
                    else:
                        paste(canvas, autotile(OW, prefix, code), px, py)

    # Dither neighboring biome fills across the shared edge so the bands break up.
    fills = {
        "snow": load_tile(OW, "snow_15"),
        "forest": load_tile(OW, "plains_15"),
        "grass": load_tile(OW, "plains_15"),
        "desert": load_tile(OW, "sand_15"),
        "beach": load_tile(OW, "sand_15"),
        "island": load_tile(OW, "plains_15"),
    }
    for y in range(1, rows - 1):
        for x in range(1, cols - 1):
            if not land[y][x] or road_cells[y][x] or river_cells[y][x]:
                continue
            name = biome[y][x]
            if name not in fills:
                continue
            neighbor = None
            for oy, ox in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                other = biome[y + oy][x + ox]
                if other in fills and other != name:
                    neighbor = other
                    break
            if not neighbor:
                continue
            roll = (x * 13 + y * 29) % 5
            if roll == 0:
                paste(canvas, fills[neighbor], x * 16, y * 16)
            elif roll == 1:
                paste(canvas, fills[name], x * 16, y * 16)

    for y in range(rows):
        for x in range(cols):
            if not river_cells[y][x]:
                continue
            tile = autotile(OW, "river", mask_of(river_cells, x, y))
            name = biome[y][x]
            if name == "snow":
                tile = recolor_grass(tile, "snow")
            elif name in ("desert", "beach"):
                tile = recolor_grass(tile, "sand")
            elif name == "forest":
                tile = recolor_grass(tile, "forest")
            paste(canvas, tile, x * 16, y * 16)
            if y + 1 < rows and sea[y + 1][x]:
                paste(canvas, load_tile(OW, "river_mouth_s"), x * 16, (y + 1) * 16)

    for y in range(rows):
        for x in range(cols):
            if road_cells[y][x] and not river_cells[y][x]:
                paste(canvas, autotile(OW, "road", mask_of(road_cells, x, y) or 5), x * 16, y * 16)
            if route_cells[y][x] and sea[y][x]:
                paste(canvas, autotile(OW, "route", mask_of(route_cells, x, y) or 5), x * 16, y * 16)

    def stamp_named(names: list[str], cols_n: int, x: int, y: int) -> None:
        block = Image.new("RGBA", (cols_n * 16, (len(names) // cols_n) * 16), (0, 0, 0, 0))
        stamp_block(block, [load_tile(OW, name) for name in names], 0, 0, cols_n)
        paste(canvas, block, x * 16, y * 16)

    # Broken cliff runs and overlapping ranges, so the north reads as mountains rather than a wall.
    rock_top = load_tile(SNOW, "wall_snowrock_plain_top")
    rock_face = load_tile(SNOW, "wall_snowrock_plain")
    cliff_runs = [(11, 20, 6), (24, 33, 7), (38, 47, 6), (53, 62, 7), (67, 78, 6), (82, 90, 7)]
    shade = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    shade_px = shade.load()
    for x0, x1, cy in cliff_runs:
        for x in range(x0, x1):
            if not land[cy][x]:
                continue
            paste(canvas, rock_top, x * 16, (cy - 1) * 16)
            paste(canvas, rock_face, x * 16, cy * 16)
            for sy in range((cy + 1) * 16, (cy + 2) * 16):
                for sx in range(x * 16, x * 16 + 16):
                    shade_px[sx, sy] = (28, 24, 36, 58)
    canvas.alpha_composite(shade)
    for mx, my in ((12, 2), (20, 3), (30, 2), (41, 3), (52, 2), (61, 3), (72, 2), (83, 3)):
        stamp_named([f"mountain_range_{r}{c}" for r in range(2) for c in range(3)], 3, mx, my)
    stamp_named([f"mountain_big_{r}{c}" for r in range(3) for c in range(3)], 3, 18, 1)
    stamp_named([f"mountain_big_{r}{c}" for r in range(3) for c in range(3)], 3, 70, 1)
    stamp_named([f"mountain_snow_{r}{c}" for r in range(2) for c in range(2)], 2, 28, 8)
    stamp_named([f"mountain_snow_{r}{c}" for r in range(2) for c in range(2)], 2, 60, 8)
    paste(canvas, load_tile(OW, "peak_snow"), 40 * 16, 3 * 16)
    paste(canvas, load_tile(OW, "peaks_twin_snow"), 48 * 16, 3 * 16)
    for x, y in ((22, 12), (44, 13), (70, 12), (84, 11)):
        paste(canvas, load_tile(OW, "snow_hill"), x * 16, y * 16)
    for x, y in ((18, 33), (80, 34), (28, 36), (74, 35)):
        paste(canvas, load_tile(OW, "hills"), x * 16, y * 16)
    for x, y in ((20, 44), (78, 46), (34, 48)):
        paste(canvas, load_tile(OW, "dune"), x * 16, y * 16)
        paste(canvas, load_tile(OW, "mesa"), (x + 4) * 16, (y + 1) * 16)

    decor = {
        "snow": [load_tile(OW, "trees_snowpine_3"), load_tile(OW, "tree_snowpine"), load_tile(OW, "rocks")],
        "forest": [load_tile(OW, "trees_pine_3"), load_tile(OW, "tree_pine"), load_tile(OW, "tree_round"), load_tile(OW, "trees_round_2")],
        "grass": [load_tile(OW, "tree_round"), load_tile(OW, "trees_round_2"), load_tile(OW, "bush")],
        "desert": [load_tile(OW, "tree_cactus"), load_tile(OW, "sand_stones"), load_tile(OW, "dune")],
        "beach": [load_tile(OW, "tree_palm"), load_tile(OW, "trees_palm_2"), load_tile(OW, "rocks")],
        "island": [load_tile(OW, "tree_palm"), load_tile(OW, "rocks"), load_tile(OW, "bush")],
    }
    for y in range(3, rows - 2):
        for x in range(8, cols - 8):
            if not land[y][x] or road_cells[y][x] or river_cells[y][x]:
                continue
            name = biome[y][x]
            roll = (x * 17 + y * 31 + (x * y) % 7) % 11
            if name == "forest":
                if roll > 6:
                    continue
            elif name == "snow":
                if roll > 3:
                    continue
            elif name == "beach":
                if roll > 2:
                    continue
            elif roll > 2:
                continue
            choices = decor[name]
            ox = (x * 3 + y) % 5 - 2
            oy = (y * 5 + x) % 4 - 1
            paste(canvas, choices[(x * 3 + y) % len(choices)], x * 16 + ox, y * 16 + oy)

    for x, y in ((40, 10), (72, 9)):
        paste(canvas, load_tile(OW, "snow_ice"), x * 16, y * 16)
        paste(canvas, load_tile(OW, "snow_ice"), (x + 1) * 16, y * 16)
        paste(canvas, load_tile(OW, "snow_ice"), x * 16, (y + 1) * 16)
    paste(canvas, load_tile(OW, "oasis"), 28 * 16, 45 * 16)
    paste(canvas, load_tile(OW, "ruins"), 70 * 16, 47 * 16)
    paste(canvas, load_tile(OW, "obelisk"), 74 * 16, 46 * 16)
    paste(canvas, load_tile(OW, "igloo"), 30 * 16, 11 * 16)

    castle = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    stamp_block(castle, [load_tile(OW, f"castle_{r}{c}") for r in range(3) for c in range(3)], 0, 0, 3)

    def stamp_town(kind: str, x: int, y: int) -> None:
        if kind == "castle":
            im = castle
        else:
            im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
            stamp_block(im, [load_tile(OW, n) for n in ("town_00", "town_01", "town_10", "town_11")], 0, 0, 2)
        shadow_under(canvas, x // 2 - im.width // 2 + 4, y // 2 + im.height // 2 - 4, im.width - 4)
        paste(canvas, im, x // 2 - im.width // 2, y // 2 - im.height // 2)

    stamp_town("castle", 1600, 280)
    stamp_town("town", 1480, 700)
    stamp_town("town", 1720, 1120)
    stamp_town("town", 1460, 1540)
    stamp_town("town", 1640, 1960)
    paste(canvas, load_tile(OW, "lighthouse_bottom"), 1640 // 2 + 36, 1960 // 2)
    paste(canvas, load_tile(OW, "lighthouse_top"), 1640 // 2 + 36, 1960 // 2 - 16)
    paste(canvas, load_tile(OW, "bridge_wood_h"), 62 * 16, 22 * 16)
    paste(canvas, load_tile(OW, "ship_east"), 18 * 16, 60 * 16)
    paste(canvas, load_tile(OW, "boat"), 80 * 16, 58 * 16)

    return canvas.resize((canvas.width * SCALE, canvas.height * SCALE), Image.NEAREST)


def first_frame(path: str, fw: int, fh: int) -> Image.Image:
    sheet = Image.open(path).convert("RGBA")
    return sheet.crop((0, 0, fw, fh))


def build_lineup() -> Image.Image:
    samples: list[tuple[str, Image.Image]] = []
    rejected: list[str] = []

    def take(label: str, im: Image.Image, add_outline: bool = True) -> None:
        fixed = normalize(im, add_outline=add_outline)
        if fixed is None:
            rejected.append(label)
            return
        samples.append((label, fixed))

    take("snow pine", pine(), False)
    take("snow cabin", cabin(), False)
    take("forest tree", forest_pine(), False)
    take("desert cactus", load_tile(OW, "tree_cactus"), False)
    take("palm", load_tile(OW, "tree_palm"), False)
    castle = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    stamp_block(castle, [load_tile(OW, f"castle_{r}{c}") for r in range(3) for c in range(3)], 0, 0, 3)
    take("rizhon castle", castle, False)
    town = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    stamp_block(town, [load_tile(OW, n) for n in ("town_00", "town_01", "town_10", "town_11")], 0, 0, 2)
    take("town", town, False)
    take("human soldier", first_frame(f"{PUNY}/Soldier-Blue.png", 32, 32))
    take("orc soldier", first_frame(f"{PUNY}/Orc-Soldier-Red.png", 32, 32))
    # Zenedark orcs quantize to a silver sprite that no longer matches the Puny troops, so they stay rejected.
    rejected.append("zenedark orc")
    take("king pupsik", first_frame(KING, 48, 48))
    tower_sheet = Image.open(TOWERS).convert("RGBA")
    take("code lab tower", tower_sheet.crop((0, 0, 96, 96)))
    tower = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    paste(tower, load_tile(OW, "dungeon_tower_bottom"), 8, 16)
    paste(tower, load_tile(OW, "dungeon_tower_top"), 8, 0)
    take("stone tower", tower, False)
    take("arrow", first_frame(f"{FX}/arrow.png", 16, 16), False)
    take("explosion", first_frame(f"{FX}/explosion_medium.png", 32, 32), False)
    take("fireball", first_frame(f"{FX}/fireball.png", 16, 16), False)
    take("magic bolt", first_frame(f"{FX}/magic_bolt.png", 16, 16), False)
    take("coin", first_frame(f"{FX}/coin_glint.png", 16, 16), False)

    cell_w, cell_h = 140, 150
    cols = 5
    rows = math.ceil(len(samples) / cols)
    sheet = Image.new("RGBA", (cols * cell_w, rows * cell_h + 28), (32, 36, 48, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text((8, 6), "Style lineup  |  16 px art at 2x  |  Larchrow 32 palette", fill=(236, 230, 210, 255))
    for i, (label, im) in enumerate(samples):
        x = (i % cols) * cell_w
        y = 28 + (i // cols) * cell_h
        big = im.resize((im.width * SCALE, im.height * SCALE), Image.NEAREST)
        px = x + (cell_w - big.width) // 2
        py = y + 8
        shadow = Image.new("RGBA", sheet.size, (0, 0, 0, 0))
        ImageDraw.Draw(shadow).ellipse((px + 6, py + big.height - 8, px + big.width - 2, py + big.height + 4), fill=SHADOW)
        sheet.alpha_composite(shadow)
        sheet.alpha_composite(big, (max(x + 4, px), py))
        draw.text((x + 8, y + cell_h - 18), label, fill=(220, 214, 196, 255))
    sheet.save("/tmp/sheets/style-lineup.png")
    sheet.save("/opt/cursor/artifacts/style_lineup_cohesion.png")
    print("lineup", len(samples), "rejected", rejected)
    return sheet


def save_mips(world: Image.Image) -> None:
    world.save(f"{ROOT}/maps/world-bg.png")
    world.resize((1600, 1104), Image.NEAREST).save(f"{ROOT}/maps/world-mip1.png")
    world.resize((800, 552), Image.NEAREST).save(f"{ROOT}/maps/world-overview.png")
    world.resize((400, 276), Image.NEAREST).save(f"{ROOT}/maps/world-mip3.png")


def write_battle(name: str, image: Image.Image, road: list[tuple[int, int]], water: list[dict], nobuild: list[dict]) -> None:
    image.save(f"/tmp/sheets/{name}-preview.png")
    data = slice_map(image, 32, 32, f"{ROOT}/tiles/{name}.png", extra_layers=[
        road_layer(road),
        rect_layer("water", water),
        rect_layer("nobuild", nobuild),
    ])
    with open(f"{ROOT}/maps/{name}.json", "w") as fh:
        json.dump(data, fh)
    print(name, image.size, "tiles", len(set(data["layers"][0]["data"])))


def main() -> None:
    build_lineup()
    farms, road, water, nobuild = build_farms()
    write_battle("rizhon-farms", farms, road, water, nobuild)
    telka, troad, twater, tnobuild = build_telka_farms()
    write_battle("telka-farms", telka, troad, twater, tnobuild)

    world = build_world()
    world.save("/tmp/sheets/world-preview.png")
    save_mips(world)
    world_map = slice_map(world, 32, 32, f"{ROOT}/tiles/world.png")
    with open(f"{ROOT}/maps/world.json", "w") as fh:
        json.dump(world_map, fh)
    print("world", world.size, "tiles", len(set(world_map["layers"][0]["data"])))


if __name__ == "__main__":
    main()
