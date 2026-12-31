#!/usr/bin/env python3
"""Workers at the resource buildings do their work in one direction only (view/worker.gd). Repacks their sheets with just those
frames, which saves some 45 MB of picture memory. Run after the sheets were made: python3 tools/trim_workers.py"""
import json
from PIL import Image

KEEP = {  # animation: directions
    "lumberjack": {"idle": [0], "walk": range(8), "work": [0]},
    "digger": {"walk": range(8), "work": [0]},
    "farmer": {"walk": range(8), "work": [2]},
    "g_worker": {"idle": [0], "walk": range(8), "work": [0, 2]},
}
for name, keep in KEEP.items():
    jp, pp = f"assets/units/{name}.json", f"assets/hd/units/{name}.pic"
    d = json.load(open(jp))
    im = Image.open(pp).convert("RGBA")
    rows = {d["anims"][a]["row"] + q for a, dirs in keep.items() for q in dirs}
    fr = {k: v for k, v in d["frames"].items() if int(k) // 64 in rows}
    width = max(512, int((sum(v[2] * v[3] for v in fr.values()) * 1.1) ** 0.5))
    x = y = high = 4
    high = 0
    out = Image.new("RGBA", (width, 8192))
    for k, v in sorted(fr.items(), key=lambda q: -q[1][3]):
        if x + v[2] + 4 > width:
            x, y, high = 4, y + high + 4, 0
        out.paste(im.crop((v[0], v[1], v[0] + v[2], v[1] + v[3])), (x, y))
        d["frames"][k] = [x, y] + v[2:]
        x += v[2] + 4
        high = max(high, v[3])
    d["frames"] = {k: d["frames"][k] for k in fr}
    d["anims"] = {a: q for a, q in d["anims"].items() if a in keep}
    out = out.crop((0, 0, width, (y + high + 7) // 4 * 4))
    out.save(pp, "WEBP", quality=92, method=6, alpha_quality=100, exact=True)
    json.dump(d, open(jp, "w"), separators=(",", ":"))
    print(name, im.size, "to", out.size)
