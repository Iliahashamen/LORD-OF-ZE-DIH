"""ILLYOS, the drunk builder: the axeman of Reiner's Tilesets with blond hair, bare arms and chest, a ragged cloak and patched trousers.
python3 tools/make_illyos.py   writes tools/src/units/illyos.*; then: python3 tools/hd.py units illyos"""
import json, os
import numpy as np
from PIL import Image
from scipy.ndimage import label
S = os.path.join(os.path.dirname(os.path.abspath(__file__)), "src/units/")
J = json.load(open(S + "axeman.json")); a = np.asarray(Image.open(S + "axeman.png").convert("RGBA")).copy(); w, h = J["cell"]


def paint(px, m, rgb, gain=1.0, lo=.0):
    l = px[m][:, :3].astype(float).mean(1) / 255; l = lo + l * gain; px[m, :3] = np.clip(np.outer(l, rgb), 0, 255)


for y in range(0, a.shape[0], h):
    for x in range(0, a.shape[1], w):
        q = a[y:y + h, x:x + w]; on = q[..., 3] > 200
        if not on.any(): continue
        r, g, b = [q[..., i].astype(int) for i in range(3)]; v = np.maximum(np.maximum(r, g), b); s = v - np.minimum(np.minimum(r, g), b)
        blue = on & (b > r + 14); shirt = on & (r > b + 26) & (v > 70) & (v < 185) & (s * 100 < v * 62); pads = on & (r > 150) & (g > 110) & (b < 90)
        dark = on & (v < 118) & (s < 46) & ~blue; ys, xs = np.where(on); top = ys.min()
        ly, lx = np.where(dark & (np.arange(h)[:, None] < top + 5))
        hair = np.zeros_like(on)
        if len(ly):
            cy, cx = ly.min(), int(lx[ly == ly.min()].mean()); yy, xx = np.mgrid[0:h, 0:w]; near = ((yy - cy - 5) ** 2 + (xx - cx) ** 2) < 8.2 ** 2
            n, k = label(dark & near); ids = set(n[ly, lx]) - {0}
            hair = np.isin(n, list(ids)) & near
        paint(q, hair, (255, 214, 128), 2.0, .36)
        paint(q, shirt & ~hair, (248, 198, 158), 1.0, .42)
        paint(q, blue, (150, 124, 92), 1.5, .08)
        paint(q, pads & ~hair, (150, 112, 74), .9)
        paint(q, dark & ~hair & (yy < ys.max() - 14 if len(ly) else dark), (140, 122, 88), 2.0, .06)
Image.fromarray(a).save(S + "illyos.png"); J["anims"]["work"] = dict(J["anims"]["attack"], fps=11, loop=True); json.dump(J, open(S + "illyos.json", "w"))
