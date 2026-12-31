#!/usr/bin/env python3
"""Takes the dark specks out of the snow (the old art had twigs in it; on the map they looked like stuck pixels, the more so as the
ground shader lays a second, four times larger copy over the first) and crumbs of a few pixels that floated beside soldiers.
python3 tools/clean_pics.py"""
import glob, json
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as nd

p = "assets/hd/terrain/snow.pic"
a = np.array(Image.open(p).convert("RGB"))
n = 64
big = np.pad(a, ((n, n), (n, n), (0, 0)), mode="wrap")          # it tiles
g = cv2.cvtColor(big, cv2.COLOR_RGB2GRAY).astype(np.float32)
base = cv2.medianBlur(big, 31)
bg = cv2.cvtColor(base, cv2.COLOR_RGB2GRAY).astype(np.float32)
mask = np.abs(g - bg) > 9
mask |= np.abs(big.astype(np.float32) - base).max(2) > 14
mask = nd.binary_dilation(mask, iterations=3)
out = big.astype(np.float32)
soft = cv2.GaussianBlur(big, (0, 0), 1.2).astype(np.float32)
grain = np.roll(big.astype(np.float32) - soft, (37, 23), (0, 1)).clip(-3, 3)
fill = cv2.inpaint(big, mask.astype(np.uint8), 5, cv2.INPAINT_TELEA).astype(np.float32)
fill = cv2.GaussianBlur(fill, (0, 0), 2.0) + grain
w = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 1.2)[..., None]
out = out * (1 - w) + fill * w
out = out[n:-n, n:-n].round().clip(0, 255).astype(np.uint8)
Image.fromarray(out).save(p, "WEBP", quality=93, method=6)
print("snow:", round(100 * float(mask.mean()), 1), "% repainted")

for f in sorted(glob.glob("assets/units/*.json")):
    name = f.split("/")[-1][:-5]
    if name == "projectile":
        continue
    d = json.load(open(f))
    q = f"assets/hd/units/{name}.pic"
    im = np.array(Image.open(q).convert("RGBA"))
    done = 0
    for x, y, w, h, *_ in d["frames"].values():
        c = im[y:y + h, x:x + w]
        lab, k = nd.label(c[..., 3] > 8, np.ones((3, 3)))
        if k < 2:
            continue
        size = nd.sum(np.ones_like(lab), lab, range(1, k + 1))
        for i, s in enumerate(size, 1):
            if s < 26:
                c[lab == i] = 0
                done += 1
    if done:
        Image.fromarray(im).save(q, "WEBP", quality=92, method=6, alpha_quality=100, exact=True)
        print(name, done, "crumbs")
