"""Everything that grows or lies on the land, made from simple solids and rendered three times as big as it is shown: pines, bare trees, bushes and boulders
under snow for RIZHON, and the same land thawed for NEW AMSTERDAM. Carts, crates and hay are enlarged with Real-ESRGAN.
<python with torch> tools/cyborg/trees.py props <RealESRGAN_x4plus.pth> -> /tmp/props.npz, then  xvfb-run -a python3 tools/cyborg/trees.py [--test]"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); SRC = HERE + "/../src/terrain/decor"
PROPS = ["wagon", "cart", "logs", "logs_b", "crate", "crates", "spikes", "target", "blocks", "hay", "sack", "stump"]; R3 = 3
if len(sys.argv) > 1 and sys.argv[1] == "props":
    sys.path.insert(0, HERE + "/../../intro/dev"); import sr, json, numpy as np; from PIL import Image; from scipy.ndimage import gaussian_filter as gf
    D = json.load(open(SRC + ".json")); im = Image.open(SRC + ".png").convert("RGBA"); o = {}
    for n in PROPS:
        x, y, w, h = D[n]["rect"]; q = np.pad(np.asarray(im.crop((x, y, x + w, y + h))).astype("f4") / 255, ((8, 8), (8, 8), (0, 0))); a = q[..., 3]; body = (a > .7) * 1.; c = q[..., :3] * body[..., None]; k = body.copy()
        for _ in range(6): g = np.dstack([gf(c[..., i], 1) for i in range(3)]); gk = gf(k, 1); f = (k == 0) & (gk > 1e-3); c[f] = (g / np.maximum(gk, 1e-3)[..., None])[f]; k[f] = 1
        r = sr.up(np.dstack([gf(c[..., i], .35) for i in range(3)]), sys.argv[2]); up = lambda m, s: gf(np.asarray(Image.fromarray(m.astype("f4")).resize((r.shape[1], r.shape[0]), Image.BICUBIC)), s); A_ = np.clip((up(body, 2.6) - .38) / .24, 0, 1)
        sh = np.clip(up(np.where(a > .7, a.clip(0, .45) * 0 + .4, a), 3), 0, .5); O = A_ + sh * (1 - A_); col = (r * A_[..., None] + np.array([.10, .11, .17]) * (sh * (1 - A_))[..., None]) / np.maximum(O, 1e-3)[..., None]; s = (r.shape[1] * R3 // 4, r.shape[0] * R3 // 4)
        pm = np.dstack([np.asarray(Image.fromarray(v.astype("f4")).resize(s, Image.LANCZOS)) for v in (*np.moveaxis(col * O[..., None], 2, 0), O)]); o[n] = np.dstack([pm[..., :3] / np.maximum(pm[..., 3:], 1e-3), pm[..., 3]]).clip(0, 1); o[n + "_f"] = np.array([(D[n]["foot"][0] + 8) * R3, (D[n]["foot"][1] + 8) * R3])
    np.savez("/tmp/props.npz", **o); sys.exit()
from gob_houses import *
from orc_houses import turn
N3 = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)


class Blades:
    """Many small three-cornered leaves in one piece."""
    def __init__(s): s.v, s.n, s.c = [], [], []
    def add(s, a, b, w, n, c0, c1):
        """a: foot, b: tip, w: half width vector, c0/c1: colour at foot and tip"""
        s.v += [a - w, a + w, b]; s.n += [n] * 3; s.c += [(*c0, 1), (*c0, 1), (*c1, 1)]
    def part(s): v = np.array(s.v, "f4"); return dict(v=v, n=N3(np.array(s.n, "f4")).astype("f4"), ix=np.arange(len(v)).reshape(-1, 3), col=np.array(s.c, "f4"), mat=0)


def pine(seed, h=5.2, r=1.5, snow=1, slim=1., gap=0., green=(.085, .175, .105)):
    q = np.random.default_rng(seed); B = Blades(); o = [tube((0, 0, 0), (0, h * .9, 0), .17, (.27, .18, .12), .03, 10, 3)]; L = int(h * 3.1); g = np.array(green)
    for i in range(L):
        u = i / (L - 1); y = h * (.17 + .80 * u); R = r * slim * (1 - u) ** .80 * (.80 + .20 * min(1., u * 7)) * q.uniform(.86, 1.1) + .10; m = int(11 - 5 * u)
        for k in range(m):
            if q.random() < gap: continue
            t = (k + .5 * (i % 2)) / m * 6.283 + q.normal() * .22; yy = y + q.normal() * .09; d = A(np.cos(t), 0, np.sin(t)); side = A(-np.sin(t), 0, np.cos(t)); l = R * q.uniform(.66, 1.10); n = max(5, int(l * 15))
            white = snow and q.random() < .74; till = q.uniform(.25, .55)
            for j in range(n):
                s = (j + .6) / n; c = A(0, yy, 0) + d * l * s + A(0, -.36 * l * s ** 1.4 + .10 * s, 0); lw = .34 * (1 - .55 * s) * (.6 + .5 * min(1., l)) * q.uniform(.8, 1.15); dark = .36 + .64 * s ** .8
                for z in (-1, 1):
                    tip = c + side * z * lw * .78 + d * lw * .62 + A(0, -.10 * lw - .03, 0); col = g * dark * q.uniform(.78, 1.28); B.add(c, tip, (d * .055 + side * z * .01), d * .35 + A(0, .62, 0) + side * z * .15, col * .75, col * 1.45)
                    B.add(c + A(0, -.03, 0), c + side * z * lw * .5 + d * lw * .4 + A(0, -.20 * lw - .06, 0), d * .05, d * .6 + A(0, .15, 0), col * .5, col * .85)
                if white and s > till and q.random() < .86:
                    for z in (-1, 1):
                        w = A(.80, .86, .95) * q.uniform(.93, 1.04); p = c + A(0, .035, 0); B.add(p - d * .03, p + side * z * lw * .46 * q.uniform(.5, 1.15) + d * lw * .45, d * .062, d * .30 + A(0, .95, 0), w, w)
    for j in range(7): t = j * .9; B.add(A(0, h * .95, 0) + A(np.cos(t), 0, np.sin(t)) * .03, A(np.cos(t) * .09, h * 1.04, np.sin(t) * .09), A(.02, 0, .0), A(0, .8, .4), g, np.array((.8, .86, .95)) if snow else g * 1.7)
    return o + [B.part()]


def grow(q, p, d, l, r, n, o, tips, col, bend=.35, up=.14, k=None):
    """A branch that forks."""
    a = p
    for i in range(3):
        d = N3(d + q.normal(size=3) * bend * .45 + A(0, up, 0)); b = a + d * l / 3; o.append(tube(a, b, r * (1 - .13 * i), tuple(np.array(col) * q.uniform(.85, 1.12)), r * (1 - .13 * (i + 1)), 7 if r > .03 else 4, 3, False)); a = b
        if n > 0 and i > 0 and q.random() < .75: e = N3(d + q.normal(size=3) * .85); grow(q, a, e, l * .55, r * .50, n - 1, o, tips, col, bend, up)
    if n > 0:
        for _ in range(2 if q.random() < .7 else 3): grow(q, a, N3(d + q.normal(size=3) * .55), l * q.uniform(.62, .8), r * .62, n - 1, o, tips, col, bend, up)
    else: tips.append((a, d))


def merge(o):
    """One piece of many: quicker to draw."""
    M = {}; out = []
    for p in o:
        if p.get("tex") is not None: out.append(p); continue
        M.setdefault(p.get("mat", 0), []).append(p)
    for m, L in M.items():
        k = np.cumsum([0] + [len(p["v"]) for p in L]); out.append(dict(v=np.vstack([p["v"] for p in L]), n=np.vstack([p["n"] for p in L]), ix=np.vstack([np.asarray(p["ix"]).reshape(-1, 3) + b for p, b in zip(L, k)]), col=np.vstack([np.broadcast_to(np.asarray(p["col"], "f4"), (len(p["v"]), 4)) for p in L]), mat=m))
    return out


def leafy(tips, q, cols, size=.105, n=26, r=.36):
    B = Blades()
    for a, d in tips:
        for _ in range(n):
            p = a + q.normal(size=3) * r * A(1, .75, 1) * .55; e = N3(q.normal(size=3) + A(0, .2, 0)); w = N3(np.cross(e, q.normal(size=3))) * size * .42; c = np.array(cols[q.integers(len(cols))]) * q.uniform(.7, 1.2) * (.72 + .5 * np.clip((p - a)[1] / r + .5, 0, 1)); nn = N3(p - a + A(0, .35, 0)); b = p + e * size
            B.add(p, b, w, nn, c, c * 1.15); B.add(p, p - e * size * .55, w, nn, c, c * .85)
    return [B.part()]


def tree(seed, h, r, col, n=4, thaw=0, cols=None, lv=24):
    q = np.random.default_rng(seed); o, tips = [], []; o += [tube((0, -.02, 0), (0, h * .10, 0), r * 1.55, col, r * 1.05, 10, 3, False)] + [tube((np.cos(t) * r * .7, .20, np.sin(t) * r * .7), (np.cos(t) * r * 3.2, -.03, np.sin(t) * r * 3.2), r * .52, col, r * .08, 8, 3, False) for t in np.arange(5) * 1.257 + q.normal(size=5) * .25]
    grow(q, A(0, h * .08, 0), A(.05, 1, .02), h * .36, r, n, o, tips, col, .42, .05); return merge(o) + (leafy(tips, q, cols, n=lv) if thaw else [])


def bush(seed, h, n, col, thaw=0, cols=None, conifer=0):
    if conifer: return pine(seed, h * 1.5, h * .62, not thaw, 1.1)
    q = np.random.default_rng(seed); o, tips = [], []
    for i in range(n): t = i / n * 6.28 + q.normal() * .3; grow(q, A(np.cos(t) * .07, 0, np.sin(t) * .07), N3(A(np.cos(t) * .62, 1, np.sin(t) * .62)), h * .52, .030, 2, o, tips, col, .4, .10)
    return merge(o) + (leafy(tips, q, cols, .09, 17, .22) if thaw else [])


def boulder(c, r, seed, col=(.50, .50, .53)):
    """A weathered block: a ball cut by planes."""
    q = np.random.default_rng(seed); k = 40; a, b = np.meshgrid(np.linspace(0, 6.2832, k + 1), np.linspace(0, np.pi, k // 2 + 1)); v = np.stack([np.cos(a) * np.sin(b), np.cos(b), np.sin(a) * np.sin(b)], -1).reshape(-1, 3)
    for _ in range(15): d = N3(q.normal(size=3) * A(1, .8, 1)); s = q.uniform(.60, .86); t = v @ d; v = v - np.where(t > s, t - s, 0)[:, None] * d
    v = v + .018 * np.sin(v @ q.normal(size=(3, 3)) * 7).sum(1)[:, None] * v; v = v * np.array(r); v[:, 1] += r[1] * .52; f = []
    for y in range(k // 2):
        for x in range(k): i = y * (k + 1) + x; f += [[i, i + 1, i + k + 1], [i + 1, i + k + 2, i + k + 1]]
    f = np.array(f); p = v[f]; n = N3(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])); n = np.where(((p.mean(1) - [0, r[1] * .5, 0]) * n).sum(1)[:, None] < 0, -n, n)            # flat faces: cut stone
    return [dict(v=(p.reshape(-1, 3) + np.array(c)).astype("f4"), n=np.repeat(n, 3, 0).astype("f4"), ix=np.arange(len(f) * 3).reshape(-1, 3), col=np.array([*col, 1.], "f4"), mat=5)]


OAK, DARK_, ASHB = (.36, .25, .17), (.20, .15, .13), (.40, .32, .25); SPRING, OLIVE, RUST_ = [(.25, .36, .10), (.33, .42, .13), (.20, .30, .09)], [(.30, .33, .12), (.38, .36, .14), (.24, .29, .11)], [(.33, .25, .09), (.30, .29, .10), (.38, .29, .11)]
def items(w):
    """w: 1 thawed. name -> (kind, parts, snow on top)"""
    s = not w; g = (.085, .175, .105) if s else (.085, .190, .080)
    return {"pine_a": ("tree", pine(1, 5.4, 1.55, s, green=g)), "pine_b": ("tree", pine(2, 5.0, 1.45, s, green=g)), "pine_c": ("tree", pine(3, 4.4, 1.40, s, green=g)), "pine_d": ("tree", pine(4, 5.9, 1.75, s, 1., .10, tuple(np.array(g) * .85))), "pine_e": ("tree", pine(5, 5.6, 1.15, s, 1., .05, tuple(np.array(g) * 1.1))),
            "bare_a": ("tree", tree(6, 4.3, .24, DARK_, 4, w, OLIVE)), "bare_b": ("tree", tree(17, 4.6, .24, OAK, 4, w, SPRING)), "bare_c": ("tree", tree(28, 4.7, .22, ASHB, 4, w, RUST_)), "bare_d": ("tree", tree(39, 4.2, .20, DARK_, 4, 0)),
            "bush_a": ("bush", bush(11, 1.5, 6, OAK, w, SPRING)), "bush_b": ("bush", bush(12, 1.35, 7, ASHB, w, OLIVE)), "bush_c": ("bush", bush(13, 1.7, 7, (.26, .15, .13), w, RUST_)), "bush_d": ("bush", bush(14, 1.25, 7, OAK, w, conifer=1)),
            "rock_e": ("rock", boulder((0, 0, 0), (1.05, .95, .85), 21) + boulder((.95, 0, .55), (.45, .36, .40), 22) + boulder((-.9, 0, .6), (.38, .28, .34), 23)), "rock_f": ("rock", boulder((-.25, 0, 0), (.72, .52, .58), 24) + boulder((.62, 0, .25), (.46, .34, .42), 25) + boulder((.15, 0, .68), (.26, .18, .24), 26)),
            "stones": ("prop", boulder((-.2, 0, 0), (.40, .32, .34), 27) + boulder((.32, 0, .18), (.27, .20, .25), 28) + boulder((-.05, 0, .42), (.17, .12, .16), 29)), "stones_b": ("prop", boulder((0, 0, 0), (.30, .24, .27), 30) + boulder((.32, 0, .12), (.15, .11, .14), 31)),
            **{"shroom_" + "abcd"[n]: ("prop", clump(n)) for n in range(4) if w}}


def shot(P, snow, ppu):
    ppu *= R3; r = render.Renderer(8, 8, ppu, (4, 4), ss=1); v = np.vstack([q["v"] for q in P]).astype(float); v = np.vstack([v, v * [1, 0, 1] + np.maximum(v[:, 1:2], 0) * (r.fx * .44 + r.fz * .10)]); e = v @ r.M[:2, :3].T * 4; lo, hi = e.min(0), e.max(0); r.c.release()
    foot = (int(-lo[0]) + 12, int(hi[1]) + 12); big = (foot[0] + int(hi[0]) + 12, foot[1] + int(-lo[1]) + 12); r = render.Renderer(*big, ppu, foot, ss=3, snow=snow); q = (r.draw(P, .42) * 255).clip(0, 255).astype("u1"); r.c.release(); q[q[..., 3] < 6] = 0; ys, xs = np.where(q[..., 3] > 0)
    return q[ys.min():ys.max() + 1, xs.min():xs.max() + 1], (foot[0] - xs.min(), foot[1] - ys.min())


if __name__ == "__main__":
    Z_ = np.load("/tmp/props.npz"); only = [a for a in sys.argv[1:] if a != "--test"]
    for w in (0, 1):
        fr, J = {}, {}
        for n, (kind, P) in items(w).items():
            if only and n not in only: continue
            fr[n], f = shot(P, 0. if w or kind in ("tree", "bush") and n[:4] != "bare" and n != "x" and n == "bush_d" or n.startswith("pine") else (.9 if kind in ("rock", "prop") else .75), 34 if n.startswith("shroom") else 30); J[n] = [[int(f[0]), int(f[1])], kind]
        for n in PROPS if not only else []:
            a = (Z_[n] * 255).astype("u1").copy()
            if w:             # no snow on it here: pale and grey becomes the colour of wood in shade
                c = a[..., :3].astype(float); m = np.clip((c.min(-1) - 150) / 40, 0, 1) * np.clip((40 - np.ptp(c, axis=-1)) / 18, 0, 1) * (n not in ("target", "wagon")); c = c * (1 - .55 * m[..., None]) * (1 + m[..., None] * (np.array([.02, -.06, -.22]))); a[..., :3] = c.clip(0, 255)
            a[a[..., 3] < 6] = 0; fr[n] = a; J[n] = [[int(v) for v in Z_[n + "_f"]], "prop"]
        im, at = hd.pack({n: hd.steps(a.copy()) for n, a in fr.items()}); name = "decor" + ("_thaw" if w else ""); bg = Image.new("RGB", im.size, (104, 118, 84) if w else (196, 202, 214)); bg.paste(im, (0, 0), im); bg.save("/tmp/iso/%s.jpg" % name, quality=90); print(name, im.size)
        if "--test" not in sys.argv: hd.save(im, "terrain/" + name, 80); json.dump({n: dict(rect=at[n], foot=[round(J[n][0][0] / R3, 1), round(J[n][0][1] / R3, 1)], kind=J[n][1]) for n in fr}, open(os.path.join(B, "../terrain/%s.json" % name), "w"), separators=(",", ":")); print(os.path.getsize(os.path.join(B, "../hd/terrain/%s.pic" % name)) // 1024, "KB")
