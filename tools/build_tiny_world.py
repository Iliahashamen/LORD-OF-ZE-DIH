#!/usr/bin/env python3
"""Paint the conquest world with Tiny Swords terrain, trees, and towns."""

from __future__ import annotations

import json
import math
import os
from PIL import Image

ROOT = "/agent/repos/LORD-OF-ZE-DIH"
PACK = "/tmp/itch/itch/pixelfrog-assets-tiny-swords/extracted/Tiny Swords (Free Pack)/Tiny Swords (Free Pack)"
TILE = 64
COLS = 50
ROWS = 35
WIDTH = COLS * TILE
HEIGHT = ROWS * TILE

TOWNS = [
    ("rizhon", 1600, 280, "Blue", 5),
    ("telka", 1480, 700, "Blue", 3),
    ("batyah", 1720, 1120, "Yellow", 2),
    ("amsterdam", 1460, 1540, "Purple", 4),
    ("bomboklat", 1640, 1960, "Red", 1),
]


def load(path: str) -> Image.Image:
    return Image.open(path).convert("RGBA")


def tile(sheet: Image.Image, col: int, row: int) -> Image.Image:
    return sheet.crop((col * TILE, row * TILE, (col + 1) * TILE, (row + 1) * TILE))


def land_mask() -> list[list[bool]]:
    land = [[False] * COLS for _ in range(ROWS)]
    for y in range(1, ROWS - 1):
        wave = math.sin(y * 0.33) * 1.4 + math.sin(y * 0.11) * 1.1
        half = 15.5 + 3.2 * math.sin((y / (ROWS - 1)) * math.pi)
        if y < 3 or y > ROWS - 4:
            half -= 2.5
        cx = 24.5 + wave
        for x in range(COLS):
            if abs(x + 0.5 - cx) <= half:
                land[y][x] = True
    for y in range(30, 34):
        for x in range(19, 31):
            if (x - 25) ** 2 / 22 + (y - 32) ** 2 / 5 < 1.15:
                land[y][x] = True
    cleaned = [row[:] for row in land]
    for y in range(ROWS):
        for x in range(COLS):
            neighbors = sum(
                1
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                if 0 <= x + dx < COLS and 0 <= y + dy < ROWS and land[y + dy][x + dx]
            )
            if land[y][x] and neighbors <= 2 and not (0 < x < COLS - 1 and 0 < y < ROWS - 1 and neighbors == 2 and land[y][x - 1] and land[y][x + 1]):
                # Drop one-tile spurs, keep straight coast runs.
                if neighbors < 2 or (neighbors == 2 and not ((land[y][max(0, x - 1)] and land[y][min(COLS - 1, x + 1)]) or (land[max(0, y - 1)][x] and land[min(ROWS - 1, y + 1)][x]))):
                    cleaned[y][x] = False
            if not land[y][x] and neighbors == 4:
                cleaned[y][x] = True
    return cleaned


def is_land(land: list[list[bool]], x: int, y: int) -> bool:
    return 0 <= x < COLS and 0 <= y < ROWS and land[y][x]


def foam_tile(land: list[list[bool]], x: int, y: int) -> tuple[int, int]:
    n = is_land(land, x, y - 1)
    e = is_land(land, x + 1, y)
    s = is_land(land, x, y + 1)
    w = is_land(land, x - 1, y)
    if n and e and s and w:
        return (1 + ((x + y) % 2), 1 + ((x * 3 + y) % 2))
    if not n and not w:
        return (0, 0)
    if not n and not e:
        return (3, 0)
    if not s and not w:
        return (0, 3)
    if not s and not e:
        return (3, 3)
    if not n:
        return (1 + (x % 2), 0)
    if not s:
        return (1 + (x % 2), 3)
    if not w:
        return (0, 1 + (y % 2))
    if not e:
        return (3, 1 + (y % 2))
    return (1, 1)


def region_color(y: int) -> int:
    if y < 8:
        return 5
    if y < 16:
        return 3
    if y < 23:
        return 2
    if y < 29:
        return 4
    return 1


def paste(dst: Image.Image, src: Image.Image, x: int, y: int) -> None:
    dst.paste(src, (int(x), int(y)), src)


def dirt_road(canvas: Image.Image, points: list[tuple[int, int]]) -> None:
    px = canvas.load()
    dirt = (168, 122, 72, 255)
    edge = (122, 84, 48, 255)
    for i in range(1, len(points)):
        x0, y0 = points[i - 1]
        x1, y1 = points[i]
        steps = max(abs(x1 - x0), abs(y1 - y0), 1)
        for step in range(steps + 1):
            x = int(x0 + (x1 - x0) * step / steps)
            y = int(y0 + (y1 - y0) * step / steps)
            for oy in range(-10, 11):
                for ox in range(-10, 11):
                    xx, yy = x + ox, y + oy
                    if not (0 <= xx < WIDTH and 0 <= yy < HEIGHT):
                        continue
                    dist = (ox * ox + oy * oy) ** 0.5
                    if dist <= 7:
                        px[xx, yy] = dirt
                    elif dist <= 10 and px[xx, yy][1] > 90:
                        px[xx, yy] = edge


def main() -> None:
    os.makedirs(os.path.join(ROOT, "public/assets/td/maps"), exist_ok=True)
    os.makedirs(os.path.join(ROOT, "public/assets/td/tiles"), exist_ok=True)
    water = load(os.path.join(PACK, "Terrain/Tileset/Water Background color.png"))
    sheets = {i: load(os.path.join(PACK, f"Terrain/Tileset/Tilemap_color{i}.png")) for i in range(1, 6)}
    land = land_mask()
    canvas = Image.new("RGBA", (WIDTH, HEIGHT))
    for y in range(ROWS):
        for x in range(COLS):
            canvas.paste(water, (x * TILE, y * TILE))
            if not land[y][x]:
                continue
            if is_land(land, x, y - 1) and is_land(land, x + 1, y) and is_land(land, x, y + 1) and is_land(land, x - 1, y):
                # Seamless plateau fill lives on the cliff half of the sheet.
                col, row = 6, 1
            else:
                col, row = foam_tile(land, x, y)
            piece = tile(sheets[region_color(y)], col, row)
            canvas.paste(piece, (x * TILE, y * TILE), piece)

    tree = load(os.path.join(PACK, "Terrain/Resources/Wood/Trees/Tree1.png")).crop((0, 0, 256, 256))
    tree2 = load(os.path.join(PACK, "Terrain/Resources/Wood/Trees/Tree2.png")).crop((0, 0, 256, 256))
    bush = load(os.path.join(PACK, "Terrain/Decorations/Bushes/Bushe1.png")).crop((0, 0, 128, 128))
    rock = load(os.path.join(PACK, "Terrain/Decorations/Rocks/Rock1.png"))
    gold = load(os.path.join(PACK, "Terrain/Resources/Gold/Gold Resource/Gold_Resource.png"))
    sheep = load(os.path.join(PACK, "Terrain/Resources/Meat/Sheep/Sheep_Idle.png")).crop((0, 0, 128, 128))

    for y in range(2, ROWS - 2):
        for x in range(2, COLS - 2):
            if not land[y][x] or not land[y][x - 1] or not land[y][x + 1]:
                continue
            n = (x * 17 + y * 31) % 29
            px, py = x * TILE, y * TILE
            near_town = any(abs(px - town[1]) < 220 and abs(py - town[2]) < 180 for town in TOWNS)
            if near_town:
                continue
            if n == 0:
                paste(canvas, tree if (x + y) % 2 == 0 else tree2, px - 64, py - 140)
            elif n == 5:
                paste(canvas, bush, px - 16, py - 40)
            elif n == 11:
                paste(canvas, rock, px + 8, py + 8)
            elif n == 17 and y > 10:
                paste(canvas, sheep, px - 20, py - 40)
            elif n == 23:
                paste(canvas, gold, px, py - 20)

    road = [(town[1], town[2]) for town in TOWNS]
    dirt_road(canvas, road)

    for name, x, y, color, _region in TOWNS:
        castle = load(os.path.join(PACK, f"Buildings/{color} Buildings/Castle.png"))
        house = load(os.path.join(PACK, f"Buildings/{color} Buildings/House1.png"))
        paste(canvas, castle, x - castle.width // 2, y - castle.height + 24)
        paste(canvas, house, x - 150, y - 40)
        paste(canvas, house, x + 70, y - 20)
        paste(canvas, tree, x - 220, y - 150)
        paste(canvas, tree2, x + 120, y - 140)

    maps = os.path.join(ROOT, "public/assets/td/maps")
    canvas.save(os.path.join(maps, "world-bg.png"))
    overview = canvas.resize((WIDTH // 4, HEIGHT // 4), Image.NEAREST)
    overview.save(os.path.join(maps, "world-overview.png"))

    def tiled(image: str, width: int, height: int) -> dict:
        return {
            "width": width,
            "height": height,
            "tilewidth": TILE,
            "tileheight": TILE,
            "tilesets": [],
            "layers": [
                {
                    "type": "imagelayer",
                    "name": "ground",
                    "image": image,
                    "x": 0,
                    "y": 0,
                }
            ],
        }

    with open(os.path.join(maps, "world.json"), "w") as fh:
        json.dump(tiled("world-bg.png", COLS, ROWS), fh)
    overview_map = tiled("world-overview.png", COLS, ROWS)
    overview_map["tilewidth"] = TILE // 4
    overview_map["tileheight"] = TILE // 4
    with open(os.path.join(maps, "world-overview.json"), "w") as fh:
        json.dump(overview_map, fh)
    preview = canvas.resize((WIDTH // 4, HEIGHT // 4), Image.NEAREST)
    preview.save("/tmp/tiny-world-preview.png")
    print("world", canvas.size, "overview", overview.size)


if __name__ == "__main__":
    main()
