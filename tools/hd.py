"""Twice the detail for every sprite: Real-ESRGAN on the 1x art in tools/src, outlines and shadows kept apart, then packed tight.
env ESRGAN = weights.  python3 tools/hd.py units [name…] | buildings [name…] | decor | terrain | pack [name…]"""
import os, sys, json, glob, importlib.util
os.environ.setdefault("OMP_NUM_THREADS", "1")
from multiprocessing import Pool
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as gf
Image.MAX_IMAGE_PIXELS = None
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."); S = R + "/tools/src/"; A = R + "/assets/"; K = 2
_n = {}


def net(rgb):
    if not _n:
        sp = importlib.util.spec_from_file_location("gp", R + "/ui/dev/gen_portraits.py"); m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m); _n["m"] = m; _n["P"] = m.load(os.environ["ESRGAN"])
    return _n["m"].up(rgb.astype(np.float32), _n["P"])


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def bleed(c, al, n=10):
    """Colour runs out past the outline, so that no dark rim appears."""
    c = c * al[..., None]; w = al.astype(np.float32)
    for _ in range(n):
        s = np.zeros_like(w); d = np.zeros_like(c)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)): s += np.roll(w, (dy, dx), (0, 1)); d += np.roll(c, (dy, dx), (0, 1))
        f = (w == 0) & (s > 0); c[f] = d[f] / s[f][:, None]; w[f] = 1
    c[w == 0] = .4; return c


def half(a, w, h): return np.dstack([np.asarray(Image.fromarray(a[..., i].astype(np.float32)).resize((w, h), Image.LANCZOS)) for i in range(a.shape[2])])


def crisp(c, k, r): return c + k * (c - np.dstack([gf(c[..., i], r) for i in range(3)]))


def double(im, hard, grain=.0, sharp=.55):
    """RGBA picture at K times the size. hard: pixel outline (soldiers) that must be rounded; else the soft alpha is enlarged as it is."""
    P = 8; q = np.pad(np.asarray(im).astype(np.float32) / 255, ((P, P), (P, P), (0, 0))); H, W = q.shape[:2]; a = q[..., 3]
    fig = a > (.78 if hard else .5)
    if not fig.any(): return np.asarray(im.resize((im.width * K, im.height * K), Image.BICUBIC)).astype(np.float32) / 255
    c = bleed(q[..., :3].copy(), fig if hard else a > .85 if (a > .85).any() else fig); src = c
    if hard: c = np.dstack([gf(c[..., i], .4) for i in range(3)])
    big = half(net(c), W * K, H * K)
    if grain: up = half(src, W * K, H * K); big = big + grain * (up - np.dstack([gf(up[..., i], 1.6) for i in range(3)]))
    big = crisp(big, sharp, 1.0).clip(0, 1); sh = np.where(fig, 0, a)
    if hard:
        al = half(ss(.27, .60, gf(np.repeat(np.repeat(fig.astype(np.float32), 4, 0), 4, 1), 3.0))[..., None], W * K, H * K)[..., 0].clip(0, 1)
        s = gf(np.asarray(Image.fromarray(np.where(fig, sh.max(), sh).astype(np.float32)).resize((W * K, H * K), Image.BICUBIC)), .8).clip(0, 1) if sh.any() else al * 0
        near = gf((np.asarray(Image.fromarray(sh.astype(np.float32)).resize((W * K, H * K), Image.BICUBIC)) > .05).astype(np.float32), 1.5); s = s * np.clip(near * 1.6, 0, 1)
        o = al + s * (1 - al); sc = np.average(q[..., :3][(sh > .1)], axis=0) if (sh > .1).any() else np.zeros(3)
        rgb = (big * al[..., None] + sc * (s * (1 - al))[..., None]) / np.maximum(o, 1e-4)[..., None]
    else:
        # solid part from the net (crisp edge), shadow by plain enlargement
        body = np.clip((a - .45) / .5, 0, 1); al = half(net(np.dstack([body] * 3)), W * K, H * K).mean(2); al = ss(.12, .88, al)
        s0 = np.where(a > .72, .0, a); wt = (a <= .72).astype(np.float32); s0 = gf(s0, .7) / np.maximum(gf(wt, .7), .05) * (a < .98); s = np.asarray(Image.fromarray(s0.astype(np.float32)).resize((W * K, H * K), Image.BICUBIC)).clip(0, .8)
        o = al + s * (1 - al); shp = (a > .04) & (a < .4); sc = q[..., :3][shp].mean(0) if shp.any() else np.zeros(3)
        rgb = (big * al[..., None] + sc * (s * (1 - al))[..., None]) / np.maximum(o, 1e-4)[..., None]
    out = np.dstack([rgb, o]).clip(0, 1); out[o < .02] = 0; return out[P * K:-P * K, P * K:-P * K]


def img(a): return Image.fromarray((a.clip(0, 1) * 255 + .5).astype(np.uint8))


def pack(frames, width=0, pad=4):
    """{key: RGBA array} -> (atlas, {key: [x, y, w, h]}) on shelves, tallest first."""
    L = sorted(frames.items(), key=lambda q: -q[1].shape[0]); area = sum((f.shape[0] + pad) * (f.shape[1] + pad) for _, f in L)
    W = width or int(min(4096, max(np.sqrt(area) * 1.05, max(f.shape[1] for _, f in L) + pad))); W += -W % 4; x = y = pad; h = 0; at = {}
    for k, f in L:
        if x + f.shape[1] + pad > W: x = pad; y += h + pad; h = 0
        at[k] = [x, y, f.shape[1], f.shape[0]]; x += f.shape[1] + pad; h = max(h, f.shape[0])
    H = y + h + pad; H += -H % 4; o = np.zeros((H, W, 4), np.uint8)
    for k, f in L: x, y, w, h = at[k]; o[y:y + h, x:x + w] = f
    return Image.fromarray(o), at


def steps(a):
    """Fewer steps of transparency: soft shadows look the same and the file is a quarter smaller."""
    al = a[..., 3].astype(int); a[..., 3] = np.where(al > 246, 255, np.where(al < 8, 0, (al + 6) // 12 * 12)).clip(0, 255); a[a[..., 3] == 0] = 0; return a


def save(a, name, q):
    """assets/hd/<name>.pic is a WebP that the game opens itself (view/sprites.gd). Colour goes a little past the outline, so edges stay clean when it is shrunk."""
    a = np.asarray(a); f = A + f"hd/{name}.pic"; os.makedirs(os.path.dirname(f), exist_ok=True)
    if a.shape[2] == 4:
        c = a[..., :3].astype(np.float32); w = (a[..., 3] > 0); g = bleed(c, w, 6); far = ~(gf(w.astype(np.float32), 2.0, truncate=3) > 1e-5); g[far] = 0; a = np.dstack([g.clip(0, 255).astype(np.uint8), a[..., 3]])
    Image.fromarray(a).save(f, "WEBP", quality=q, method=6, exact=True)


def write(name, fr, foot, anims, res):
    """fr: {(row, col): full cell RGBA uint8}. Same pictures are stored once."""
    cut, box, seen, same = {}, {}, {}, {}
    for k, f in fr.items():
        f = steps(f.copy()); on = f[..., 3] > 0
        if not on.any(): continue
        x = np.where(on.any(0))[0]; y = np.where(on.any(1))[0]; f = f[y[0]:y[-1] + 1, x[0]:x[-1] + 1]; box[k] = [int(x[0]), int(y[0])]; b = f.tobytes()
        if b in seen: same[k] = seen[b]
        else: seen[b] = k; cut[k] = f
    im, at = pack(cut); save(im, f"units/{name}", 74)
    F = {str(r * 64 + c): at[same.get((r, c), (r, c))] + [round(box[r, c][0] - foot[0], 2), round(box[r, c][1] - foot[1], 2)] for r, c in fr if (r, c) in box}
    json.dump(dict(anims=anims, res=res, frames=F), open(A + f"units/{name}.json", "w"), separators=(",", ":")); print(name, im.size, len(cut), "pictures", flush=True)


def cells(png, J):
    w, h = J["cell"]; a = np.asarray(Image.open(png).convert("RGBA"))
    return {(v["row"] + d, c): a[(v["row"] + d) * h:(v["row"] + d + 1) * h, c * w:(c + 1) * w] for v in J["anims"].values() for d in range(8) for c in range(v["n"])}


def _one(q):
    k, f = q; on = f[..., 3] > 0; out = np.zeros((f.shape[0] * K, f.shape[1] * K, 4), np.uint8)
    if on.any():
        x = np.where(on.any(0))[0]; y = np.where(on.any(1))[0]; x0, x1, y0, y1 = max(x[0] - 1, 0), min(x[-1] + 2, f.shape[1]), max(y[0] - 1, 0), min(y[-1] + 2, f.shape[0])
        out[y0 * K:y1 * K, x0 * K:x1 * K] = np.asarray(img(double(Image.fromarray(f[y0:y1, x0:x1]), True)))
    return k, out


def _bld(n):
    if n == "wall":                                                # one wall piece stands next to the other: no edge between them
        a = np.asarray(Image.open(S + "buildings/wall.png").convert("RGBA")); b = np.concatenate([a[:, -16:], a, a[:, :16]], 1); return n, np.asarray(img(double(Image.fromarray(b), False, .2, .35)))[:, 32:-32]
    return n, np.asarray(img(double(Image.open(S + f"buildings/{n}.png").convert("RGBA"), False, .2, .35)))
def _dec(q):
    n, r = q; d = Image.open(S + "terrain/decor.png").convert("RGBA").crop((r[0], r[1], r[0] + r[2], r[1] + r[3])); return n, np.asarray(img(double(d, False, .2, .15 if r[3] > 100 else .3)))


def _ter(n):
    a = np.asarray(Image.open(S + f"terrain/{n}.png").convert("RGB")).astype(np.float32) / 255; N = a.shape[0]; P = 16; p = np.pad(a, ((P, P), (P, P), (0, 0)), mode="wrap")
    b = half(net(p), (N + 2 * P) * 2, (N + 2 * P) * 2)[P * 2:-P * 2, P * 2:-P * 2]; g = np.dstack([gf(a[..., i], 1.5, mode="wrap") for i in range(3)])
    k = ss(.72, .58, b.mean(2))[..., None] * .5 + .2 if n in ("dirt", "field") else .4          # not on the snow patches, they would look sandy
    b = b + k * np.tile(a - g, (2, 2, 1))                       # the old grain once more at half the size: real detail for close views
    s = np.dstack([gf(b[..., i], 1.0, mode="wrap") for i in range(3)]); save(img(b + .3 * (b - s)), f"terrain/{n}", 82); return n


if __name__ == "__main__":
    what, names = sys.argv[1], sys.argv[2:]
    with Pool(4) as p:
        if what == "units":
            for n in names or sorted(os.path.basename(f)[:-5] for f in glob.glob(S + "units/*.json") if True):
                J = json.load(open(S + f"units/{n}.json")); assert "res" not in J, n
                write(n, dict(p.imap_unordered(_one, list(cells(S + f"units/{n}.png", J).items()), 4)), [v * K for v in J["foot"]], J["anims"], K)
        elif what == "pack":                                       # grid sheets that are rendered large already (cyborgs, bosses): in place
            for n in names:
                J = json.load(open(A + f"units/{n}.json"))
                if "cell" in J: write(n, cells(A + f"units/{n}.png", J), J["foot"], J["anims"], J["res"]); os.remove(A + f"units/{n}.png")
        elif what == "buildings":
            B = json.load(open(S + "buildings/buildings.json"))
            for n, a in p.imap_unordered(_bld, names or [n for n in B if not n.startswith("cy_")]): save(steps(a.copy()), f"buildings/{n}", 82); B[n]["res"] = K; print(n, end=" ", flush=True)
            if not names: json.dump(B, open(A + "buildings/buildings.json", "w"), separators=(",", ":"))
        elif what == "decor":
            D = json.load(open(S + "terrain/decor.json")); im, at = pack({n: steps(a.copy()) for n, a in p.imap_unordered(_dec, [(n, d["rect"]) for n, d in D.items()])})
            for n, d in D.items(): d["rect"] = at[n]
            save(im, "terrain/decor", 82); json.dump(D, open(A + "terrain/decor.json", "w"), separators=(",", ":")); print("decor", im.size)
        elif what == "terrain": print(list(p.imap_unordered(_ter, names or ["snow", "dirt", "rock", "ice", "field"])))
