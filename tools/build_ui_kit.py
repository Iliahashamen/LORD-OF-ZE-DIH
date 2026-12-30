#!/usr/bin/env python3
"""Assemble Tiny Swords UI sheets into integer-scale 9-slice pieces."""

from __future__ import annotations

import os
from PIL import Image

SRC = "/tmp/itch/itch/pixelfrog-assets-tiny-swords/extracted/Tiny Swords (Free Pack)/Tiny Swords (Free Pack)/UI Elements/UI Elements"
ROOT = "/agent/repos/LORD-OF-ZE-DIH"
OUT = os.path.join(ROOT, "public/assets/ui")
TOWERS = os.path.join(ROOT, "public/assets/td/towers")
SCALE = 1


def load(path: str) -> Image.Image:
    return Image.open(path).convert("RGBA")


def runs(im: Image.Image, axis: str) -> list[tuple[int, int]]:
    px = im.load()
    w, h = im.size
    flags = []
    if axis == "x":
        flags = [any(px[x, y][3] > 8 for y in range(h)) for x in range(w)]
    else:
        flags = [any(px[x, y][3] > 8 for x in range(w)) for y in range(h)]
    out: list[tuple[int, int]] = []
    start = None
    for i, on in enumerate(flags):
        if on and start is None:
            start = i
        if not on and start is not None:
            out.append((start, i - 1))
            start = None
    if start is not None:
        out.append((start, len(flags) - 1))
    return out


def nine_solid(im: Image.Image, corner: int) -> tuple[Image.Image, tuple[int, int, int, int]]:
    cropped = crop_opaque(im)
    return cropped, (corner, corner, corner, corner)


def nine(im: Image.Image) -> tuple[Image.Image, tuple[int, int, int, int]]:
    xs = runs(im, "x")
    ys = runs(im, "y")
    if len(xs) != 3 or len(ys) != 3:
        raise SystemExit(f"expected 9-slice bands, got x={xs} y={ys}")
    cols = [im.crop((a, 0, b + 1, im.height)) for a, b in xs]
    # Recrop each cell to its own opaque rows later by pasting full column strips.
    pieces = []
    for y0, y1 in ys:
        row = []
        for x0, x1 in xs:
            row.append(im.crop((x0, y0, x1 + 1, y1 + 1)))
        pieces.append(row)
    widths = [p.width for p in pieces[0]]
    heights = [row[0].height for row in pieces]
    canvas = Image.new("RGBA", (sum(widths), sum(heights)), (0, 0, 0, 0))
    y = 0
    for r, row in enumerate(pieces):
        x = 0
        for c, piece in enumerate(row):
            canvas.paste(piece, (x, y), piece)
            x += widths[c]
        y += heights[r]
    # slice: top, right, bottom, left
    slice_ = (heights[0], widths[2], heights[2], widths[0])
    return canvas, slice_


def save_scaled(im: Image.Image, name: str) -> None:
    scaled = im.resize((im.width * SCALE, im.height * SCALE), Image.NEAREST)
    scaled.save(os.path.join(OUT, name))
    print(name, im.size, "->", scaled.size)


def disabled(im: Image.Image) -> Image.Image:
    out = im.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]
            if a < 8:
                continue
            v = int(0.35 * r + 0.45 * g + 0.2 * b)
            px[x, y] = (v, v, min(255, v + 8), a)
    return out


def match_canvas(im: Image.Image, like: Image.Image) -> Image.Image:
    canvas = Image.new("RGBA", like.size, (0, 0, 0, 0))
    canvas.paste(im, ((like.width - im.width) // 2, (like.height - im.height) // 2), im)
    return canvas


def hover(im: Image.Image) -> Image.Image:
    out = im.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]
            if a < 8:
                continue
            px[x, y] = (min(255, r + 28), min(255, g + 28), min(255, b + 18), a)
    return out


def crop_icon(path: str, box: int = 64) -> Image.Image:
    im = load(path)
    # First animation frame sits at the left of the sheet.
    frame_w = im.height if im.width > im.height else im.width
    frame = im.crop((0, 0, min(frame_w, im.width), im.height))
    bbox = frame.getbbox()
    if bbox:
        frame = frame.crop(bbox)
    # Integer nearest-neighbor only: shrink by 2 when the frame is larger than the box.
    while frame.width > box or frame.height > box:
        frame = frame.resize((max(1, frame.width // 2), max(1, frame.height // 2)), Image.NEAREST)
    canvas = Image.new("RGBA", (box, box), (0, 0, 0, 0))
    canvas.paste(frame, ((box - frame.width) // 2, box - frame.height), frame)
    return canvas


def crop_opaque(im: Image.Image) -> Image.Image:
    box = im.getbbox()
    return im.crop(box) if box else im


def _row(im: Image.Image, y: int) -> list[tuple[int, int, int, int]]:
    px = im.load()
    return [px[x, y] for x in range(im.width)]


def _col(im: Image.Image, x: int) -> list[tuple[int, int, int, int]]:
    px = im.load()
    return [px[x, y] for y in range(im.height)]


def _mad(a: list[tuple[int, int, int, int]], b: list[tuple[int, int, int, int]]) -> float:
    return sum(abs(p[i] - q[i]) for p, q in zip(a, b) for i in range(4)) / (len(a) * 4)


PAPER_FILL = (238, 225, 198, 255)
PAPER_STITCH = {(226, 208, 194, 255), (196, 178, 175, 255)}


def clean_paper(im: Image.Image) -> Image.Image:
    """Replace the stitched plus-grid with the plain paper fill."""
    out = im.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            if px[x, y] in PAPER_STITCH:
                px[x, y] = PAPER_FILL
    return out


def paper_fill_tile(paper: Image.Image) -> Image.Image:
    px = paper.load()
    for y in range(paper.height - 16):
        for x in range(paper.width - 16):
            if all(px[x + dx, y + dy] == PAPER_FILL for dy in range(16) for dx in range(16)):
                return paper.crop((x, y, x + 16, y + 16))
    tile = Image.new("RGBA", (16, 16), PAPER_FILL)
    return tile


def clean_wood(im: Image.Image) -> Image.Image:
    """Remove the dashed stitch lines from the wood table face."""
    out = im.copy()
    px = out.load()

    def woodish(pixel: tuple[int, int, int, int]) -> bool:
        return pixel[3] > 200 and pixel[0] > 120 and pixel[1] > 70 and pixel[2] > 50

    for y in range(30, out.height - 30):
        for x in range(24, out.width - 24):
            pixel = px[x, y]
            if pixel[3] > 200 and sum(pixel[:3]) < 210 and pixel[0] < 100:
                for dy in (-8, -6, -4, 4, 6, 8):
                    yy = y + dy
                    if 0 <= yy < out.height and woodish(px[x, yy]):
                        px[x, y] = px[x, yy]
                        break
    return out


def seamless_wood_fill(wood: Image.Image, slice_: tuple[int, int, int, int]) -> tuple[Image.Image, Image.Image, Image.Image]:
    """Crop rails and fill from the same rows so the grain continues across the join."""
    top, right, bottom, left = slice_
    best: tuple[float, int, int] | None = None
    for height in range(12, min(40, wood.height - top - bottom) + 1):
        for y0 in range(top + 4, wood.height - bottom - height + 1):
            # Skip the dark shadow tucked under the top rail.
            band = [_row(wood, y) for y in range(y0, y0 + height)]
            avg = sum(sum(px[:3]) for row in band for px in row) / (len(band) * wood.width * 3)
            if avg < 100:
                continue
            score = _mad(_row(wood, y0), _row(wood, y0 + height - 1))
            if best is None or score < best[0]:
                best = (score, y0, height)
    if best is None:
        raise SystemExit("wood center has no tile")
    _, y0, height = best
    fill = wood.crop((left, y0, wood.width - right, y0 + height))
    edge_left = wood.crop((0, y0, left, y0 + height))
    edge_right = wood.crop((wood.width - right, y0, wood.width, y0 + height))
    print("wood-fill", fill.size, "wrap", round(best[0], 3), "y", y0)
    return fill, edge_left, edge_right


def ribbon_row(sheet: Image.Image, row: int) -> tuple[Image.Image, tuple[int, int, int, int]]:
    ys = runs(sheet, "y")
    y0, y1 = ys[row]
    band = sheet.crop((0, y0, sheet.width, y1 + 1))
    xs = runs(band, "x")
    if len(xs) != 3:
        raise SystemExit(f"expected 3 ribbon bands, got {xs}")
    parts = [band.crop((a, 0, b + 1, band.height)) for a, b in xs]
    canvas = Image.new("RGBA", (sum(p.width for p in parts), band.height), (0, 0, 0, 0))
    x = 0
    for part in parts:
        canvas.paste(part, (x, 0), part)
        x += part.width
    # Horizontal 3-slice stored as top/right/bottom/left with no vertical caps.
    return canvas, (0, parts[2].width, 0, parts[0].width)


def bar_three(path: str) -> tuple[Image.Image, tuple[int, int]]:
    im = load(path)
    xs = runs(im, "x")
    ys = runs(im, "y")
    y0, y1 = ys[0]
    parts = [im.crop((a, y0, b + 1, y1 + 1)) for a, b in xs]
    canvas = Image.new("RGBA", (sum(p.width for p in parts), parts[0].height), (0, 0, 0, 0))
    x = 0
    for part in parts:
        canvas.paste(part, (x, 0), part)
        x += part.width
    return canvas, (parts[0].width, parts[-1].width)


def cursor() -> Image.Image:
    im = load(os.path.join(SRC, "Cursors/Cursor_01.png"))
    bbox = im.getbbox()
    return im.crop(bbox) if bbox else im


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    slices: dict[str, tuple[int, int, int, int]] = {}

    wood, slices["wood"] = nine(clean_wood(load(os.path.join(SRC, "Wood Table/WoodTable.png"))))
    wood_fill, wood_edge_left, wood_edge_right = seamless_wood_fill(wood, slices["wood"])
    paper, slices["paper"] = nine(clean_paper(load(os.path.join(SRC, "Papers/RegularPaper.png"))))
    special, slices["special"] = nine(clean_paper(load(os.path.join(SRC, "Papers/SpecialPaper.png"))))
    paper_fill = paper_fill_tile(paper)
    blue, slices["blue"] = nine(load(os.path.join(SRC, "Buttons/BigBlueButton_Regular.png")))
    blue_down = match_canvas(nine(load(os.path.join(SRC, "Buttons/BigBlueButton_Pressed.png")))[0], blue)
    red, slices["red"] = nine(load(os.path.join(SRC, "Buttons/BigRedButton_Regular.png")))
    red_down = match_canvas(nine(load(os.path.join(SRC, "Buttons/BigRedButton_Pressed.png")))[0], red)
    small, slices["small"] = nine_solid(load(os.path.join(SRC, "Buttons/SmallBlueSquareButton_Regular.png")), 18)
    small_down = match_canvas(nine_solid(load(os.path.join(SRC, "Buttons/SmallBlueSquareButton_Pressed.png")), 18)[0], small)
    small_red, _ = nine_solid(load(os.path.join(SRC, "Buttons/SmallRedSquareButton_Regular.png")), 18)
    small_red_down = match_canvas(nine_solid(load(os.path.join(SRC, "Buttons/SmallRedSquareButton_Pressed.png")), 18)[0], small_red)
    banner, slices["banner"] = nine(load(os.path.join(SRC, "Banners/Banner.png")))

    ribbons = load(os.path.join(SRC, "Ribbons/BigRibbons.png"))
    ribbon, slices["ribbon"] = ribbon_row(ribbons, 0)
    ribbon_red, _ = ribbon_row(ribbons, 1)
    ribbon_gold, _ = ribbon_row(ribbons, 2)
    small_ribbons = load(os.path.join(SRC, "Ribbons/SmallRibbons.png"))
    ribbon_small, slices["ribbon-small"] = ribbon_row(small_ribbons, 0)
    ribbon_small_gold, _ = ribbon_row(small_ribbons, 4)

    for name, im in {
        "wood.png": wood,
        "wood-fill.png": wood_fill,
        "wood-edge-left.png": wood_edge_left,
        "wood-edge-right.png": wood_edge_right,
        "paper.png": paper,
        "paper-fill.png": paper_fill,
        "special.png": special,
        "btn.png": blue,
        "btn-hover.png": hover(blue),
        "btn-down.png": blue_down,
        "btn-off.png": disabled(blue),
        "btn-red.png": red,
        "btn-red-hover.png": hover(red),
        "btn-red-down.png": red_down,
        "banner.png": banner,
        "ribbon.png": ribbon,
        "ribbon-red.png": ribbon_red,
        "ribbon-gold.png": ribbon_gold,
        "btn-small.png": small,
        "btn-small-hover.png": hover(small),
        "btn-small-down.png": small_down,
        "btn-small-off.png": disabled(small),
        "btn-small-red.png": small_red,
        "btn-small-red-hover.png": hover(small_red),
        "btn-small-red-down.png": small_red_down,
        "btn-small-red-off.png": disabled(small_red),
        "tiny-blue-hover.png": hover(crop_opaque(load(os.path.join(SRC, "Buttons/TinySquareBlueButton.png")))),
        "tiny-red-hover.png": hover(crop_opaque(load(os.path.join(SRC, "Buttons/TinySquareRedButton.png")))),
        "ribbon-small.png": ribbon_small,
        "ribbon-small-gold.png": ribbon_small_gold,
        "tiny-blue.png": crop_opaque(load(os.path.join(SRC, "Buttons/TinySquareBlueButton.png"))),
        "tiny-red.png": crop_opaque(load(os.path.join(SRC, "Buttons/TinySquareRedButton.png"))),
    }.items():
        save_scaled(im, name)

    bar, slices["bar"] = bar_three(os.path.join(SRC, "Bars/BigBar_Base.png"))
    bar_small, slices["bar-small"] = bar_three(os.path.join(SRC, "Bars/SmallBar_Base.png"))
    save_scaled(bar, "bar.png")
    save_scaled(bar_small, "bar-small.png")
    save_scaled(crop_opaque(load(os.path.join(SRC, "Bars/BigBar_Fill.png"))), "bar-fill.png")
    save_scaled(crop_opaque(load(os.path.join(SRC, "Bars/SmallBar_Fill.png"))), "bar-fill-small.png")
    save_scaled(cursor(), "cursor.png")
    save_scaled(crop_opaque(load(os.path.join(SRC, "Cursors/Cursor_02.png"))), "cursor-hand.png")

    icons = {
        "icon-wood.png": "Icons/Icon_01.png",
        "icon-gold.png": "Icons/Icon_03.png",
        "icon-meat.png": "Icons/Icon_04.png",
        "icon-sword.png": "Icons/Icon_05.png",
        "icon-shield.png": "Icons/Icon_06.png",
        "icon-gem.png": "Icons/Icon_07.png",
        "icon-gear.png": "Icons/Icon_10.png",
        "icon-info.png": "Icons/Icon_11.png",
        "icon-close.png": "Icons/Icon_09.png",
    }
    for dest, src in icons.items():
        save_scaled(crop_opaque(load(os.path.join(SRC, src))), dest)

    for faction in ("humans", "orcs"):
        for line in ("ranged", "barracks", "magic", "artillery"):
            save_scaled(crop_icon(os.path.join(TOWERS, f"{faction}-{line}-1.png")), f"tower-{faction}-{line}.png")
        save_scaled(crop_icon(os.path.join(ROOT, "public/assets/td/units", f"{faction}-soldier.png"), 48), f"icon-soldier-{faction}.png")

    sword = load(os.path.join(SRC, "Swords/Swords.png"))
    band = sword.crop((0, 0, sword.width, 128))
    parts = []
    for x0, x1 in ((23, 127), (192, 255), (320, 411)):
        parts.append(crop_opaque(band.crop((x0, 0, x1 + 1, band.height))))
    blade = Image.new("RGBA", (sum(part.width for part in parts), max(part.height for part in parts)), (0, 0, 0, 0))
    x = 0
    for part in parts:
        blade.paste(part, (x, (blade.height - part.height) // 2), part)
        x += part.width
    save_scaled(blade, "sword-blue.png")

    slots = {
        "slot-blue.png": "Buttons/SmallBlueSquareButton_Regular.png",
        "slot-blue-down.png": "Buttons/SmallBlueSquareButton_Pressed.png",
        "slot-red.png": "Buttons/SmallRedSquareButton_Regular.png",
        "slot-red-down.png": "Buttons/SmallRedSquareButton_Pressed.png",
    }
    cropped = {name: crop_opaque(load(os.path.join(SRC, src))) for name, src in slots.items()}
    slot_w = max(im.width for im in cropped.values())
    slot_h = max(im.height for im in cropped.values())
    like = Image.new("RGBA", (slot_w, slot_h), (0, 0, 0, 0))
    for name, im in cropped.items():
        save_scaled(match_canvas(im, like), name)
    save_scaled(hover(match_canvas(cropped["slot-blue.png"], like)), "slot-blue-hover.png")
    save_scaled(disabled(match_canvas(cropped["slot-blue.png"], like)), "slot-blue-off.png")

    with open(os.path.join(ROOT, "tools/ui-slices.txt"), "w") as fh:
        for key, value in slices.items():
            scaled = tuple(v * SCALE for v in value)
            fh.write(f"{key} {scaled}\n")
            print(key, scaled)


if __name__ == "__main__":
    main()
