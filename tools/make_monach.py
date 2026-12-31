"""MONACH: the ogre of tools/src/zazi.png made fat, pale and warty, at 2x the resolution. env ESRGAN = weights of Real-ESRGAN x4.
With BOSS=john it makes JOHN BLACK instead: the same ogre, lean, dark skinned and in black steel."""
import os, sys, json, importlib.util
from multiprocessing import Pool
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates as mc, gaussian_filter as gf
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."); OUT = R + "/assets/units/"; K = 2.0
J = json.load(open(R + "/tools/src/zazi.json")); IDLE = J["anims"]["idle"]["n"]; CW, CH = J["cell"]; FX, FY = J["foot"]
NW, NH, NX, NY = 280, 229, 133, 165                       # new cell and foot, in new pixels
A = Image.open(R + "/tools/src/zazi.png").convert("RGBA")
rng = np.random.default_rng(5); WARTS = [(rng.uniform(-15, 15), rng.uniform(12, 58), rng.uniform(1.1, 2.2)) for _ in range(26)]
_g = {}; JOHN = os.environ.get("BOSS") == "john"


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def cell(q):
    r, c = q
    spec = importlib.util.spec_from_file_location("p", R + "/intro/dev/paint.py")
    if "p" not in _g: m = importlib.util.module_from_spec(spec); sys.modules["p"] = m; spec.loader.exec_module(m); _g["p"] = m
    src = A.crop((c * CW, r * CH, (c + 1) * CW, (r + 1) * CH)); a = np.asarray(src).astype(np.float32)
    fig = a[..., 3] > 200; sh = np.where(fig, 0, a[..., 3]) / 255.
    if not fig.any(): return r, c, None
    ys, xs = np.where(fig); x0, x1, y0, y1 = max(xs.min() - 2, 0), min(xs.max() + 3, CW), max(ys.min() - 2, 0), min(ys.max() + 3, CH)
    f = a[y0:y1, x0:x1].copy(); f[..., 3] = fig[y0:y1, x0:x1] * 255.; big = np.asarray(_g["p"].enlarge(Image.fromarray(f.astype(np.uint8)))).astype(np.float32) / 255
    # where every new pixel comes from: wider at the belly, a heavier head, low legs
    Y, X = np.mgrid[0:NH, 0:NW].astype(np.float32); h = (NY - Y) / K; dx = (X - NX) / K
    lying = r >= 24; s = min(1., c / 7.) if lying else 0.  # the falling body goes back to an even width
    w = 1.12 + .80 * np.exp(-((h - 33) / 13.) ** 2) + .24 * np.exp(-((h - 52) / 10.) ** 2); w = w * (1 - s) + 1.25 * s
    if JOHN: w = w * 0 + 1.06
    sx = FX + dx / w; sy = FY - h / 1.06
    u = [(sy + .5 - y0) * 4 - .5, (sx + .5 - x0) * 4 - .5]
    al = mc(big[..., 3], u, order=1, cval=0); rgb = np.dstack([mc(big[..., i], u, order=1, mode="nearest") for i in range(3)])
    # green skin turns pale and sick, the red helmet rusts
    R_, G, B = rgb[..., 0], rgb[..., 1], rgb[..., 2]; l = rgb.mean(2)
    q_ = [gf(v * al, .95) / np.maximum(gf(al, .95), .01) for v in (R_, G, B)]; skin = ss(-.02, .012, q_[1] - q_[0]) * ss(.008, .035, q_[1] - q_[2]); red = ss(.12, .3, R_ - G)
    tone = np.clip(l[..., None] * 1.5 + .03, 0, 1) ** .92 * np.array([.98, .90, .70]); blot = gf(np.random.default_rng(2).normal(0, 1, (NH, NW)), 6.5); blot = blot / blot.std()
    tone = tone * (1 + .10 * blot[..., None] * np.array([-.4, .5, -.2]))
    for wx, wy, wr in WARTS:                              # warts sit on the body and move with it
        if s > .3 or JOHN: break
        d = np.hypot((dx / w - wx) * 1.2, h / 1.06 - wy); m = np.clip(1 - d / wr, 0, 1); hi = np.clip(1 - np.hypot((dx / w - wx + .5) * 1.2, h / 1.06 - wy - .6) / wr, 0, 1)
        tone = tone * (1 - .42 * np.exp(-((d - wr) / .55) ** 2)[..., None]) + (hi * .34 * (m > 0))[..., None] * np.array([1, .9, .7])
    rgb = rgb * (1 - skin[..., None]) + tone * skin[..., None]
    rust = l[..., None] * np.array([.95, .50, .36]); rgb = rgb * (1 - .8 * red[..., None]) + rust * .8 * red[..., None]
    if JOHN:
        o_ = np.dstack([R_, G, B]); steel = l[..., None] * np.array([.62, .64, .74]) + .03; rgb = o_ * .86 * np.array([.92, .98, 1.02]) * (1 - red[..., None]) + steel * red[..., None]
    rgb = np.clip(rgb + .6 * (rgb - np.dstack([gf(rgb[..., i], 1.5) for i in range(3)])), 0, 1)
    sm = gf(mc(sh, [np.clip(sy, 0, CH - 1), sx], order=1, cval=0), 1.1); o = al + sm * (1 - al)
    out = np.dstack([rgb * (al / np.maximum(o, 1e-4))[..., None] + np.array([.10, .11, .2]) * (1 - al / np.maximum(o, 1e-4))[..., None], o])
    return r, c, (out.clip(0, 1) * 255).astype(np.uint8)


if __name__ == "__main__":
    L = [(v["row"] + d, c) for v in J["anims"].values() for d in range(8) for c in range(v["n"])]
    I = J["anims"]["idle"]["row"]; L = [q for q in L if not (I <= q[0] < I + 8 and q[1] % 2)]          # every other frame of breathing is enough
    if len(sys.argv) > 1: L = [q for q in L if q[0] in (2, 3, 18, 26) and q[1] in (0, 3, 6, 9)]
    C = {}
    with Pool(4, initializer=lambda: os.environ.update(OMP_NUM_THREADS="1")) as p:
        for r, c, im in p.imap_unordered(cell, L):
            if im is not None: C[r, c // 2 if I <= r < I + 8 else c] = im
    u = np.max([q[..., 3] for q in C.values()], 0) > 8; x = np.where(u.any(0))[0]; y = np.where(u.any(1))[0]; x0, x1, y0, y1 = x[0], x[-1] + 1, y[0], y[-1] + 1; NW, NH, NX, NY = x1 - x0, y1 - y0, NX - x0, NY - y0
    S = Image.new("RGBA", (int(NW * (max(c for r, c in C) + 1)), int(NH * A.height // CH))); print("cell", NW, NH, "sheet", S.size)
    for (r, c), im in C.items(): S.paste(Image.fromarray(im[y0:y1, x0:x1]), (int(c * NW), int(r * NH)))
    NAME = "john" if JOHN else "monach"; S.save("/tmp/mon.png" if len(sys.argv) > 1 else OUT + NAME + ".png")
    J["anims"]["idle"].update(n=(IDLE + 1) // 2, fps=J["anims"]["idle"]["fps"] / 2); J.update(cell=[int(NW), int(NH)], foot=[int(NX), int(NY)], res=K); json.dump(J, open(OUT + NAME + ".json", "w"), separators=(",", ":"))
