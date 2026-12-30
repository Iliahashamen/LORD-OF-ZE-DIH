"""Shared helpers for build_assets.py: unzip, colour keying, snow, noise, sprite composition."""
import glob, json, os, zipfile
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

HAND = os.environ.get("LOZD_HANDOFF", "/home/user/handoff/handoff") + "/assets"
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets")
SRC = os.environ.get("LOZD_ART_TMP", "/tmp/lozd_art_src")
ZIPS = ["buildings/reiner_source_zips", "tiles/terrain/reiner_source_zips", "walls_gates_towers/reiner_source_zips"]


def unpack():
    """Unzip every Reiner source pack once into SRC/<pack>/."""
    for d in ZIPS:
        for z in sorted(glob.glob(f"{HAND}/{d}/*.zip")):
            to = os.path.join(SRC, os.path.basename(z)[:-4].replace(" ", "_"))
            if os.path.isdir(to):
                continue
            os.makedirs(to + ".part", exist_ok=True)
            with zipfile.ZipFile(z) as f:
                f.extractall(to + ".part")
            os.rename(to + ".part", to)


def src(pat):
    r = sorted(glob.glob(f"{SRC}/{pat}", recursive=True))
    if not r:
        raise FileNotFoundError(pat)
    return r[0]


def dil(m, n=1):
    for _ in range(n):
        p = np.pad(m, 1)
        m = p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
    return m


def blur(a, r):
    """Gaussian blur of a float 2D array (edge padded)."""
    a = np.asarray(a, np.float32)
    if r <= 0: return a
    n = max(1, int(r * 2.6 + .5)); k = np.exp(-np.arange(-n, n + 1) ** 2 / (2 * r * r)).astype(np.float32); k /= k.sum()
    for ax in (0, 1):
        p = np.pad(a, [(n, n), (0, 0)] if ax == 0 else [(0, 0), (n, n)], mode="edge"); o = np.zeros_like(a); m = a.shape[ax]
        for i, v in enumerate(k): o += v * (p[i:i + m] if ax == 0 else p[:, i:i + m])
        a = o
    return a


def lum(c):
    return c[..., 0] * .299 + c[..., 1] * .587 + c[..., 2] * .114


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(h, w, cell, seed, octaves=4, wrap=False):
    """Fractal cloud noise around 0.5 (std ~.15), filtered in Fourier space so it has no grid look and tiles."""
    H, W = (h, w) if wrap else (h + 8, w + 8)
    rng = np.random.default_rng(seed); fy = np.fft.fftfreq(H)[:, None]; fx = np.fft.rfftfreq(W)[None]; f2 = fy * fy + fx * fx
    out = np.zeros((H, W)); amp = 1.0
    for _ in range(octaves):
        s = max(.45, cell * .33)
        f = np.fft.rfft2(rng.standard_normal((H, W))) * np.exp(-2 * np.pi ** 2 * s * s * f2); f[0, 0] = 0
        g = np.fft.irfft2(f, (H, W)); out += amp * g / max(1e-9, g.std()); amp *= .55; cell /= 2
    return np.clip(.5 + out / max(1e-9, out.std()) * .15, 0, 1)[:h, :w].astype(np.float32)


class Spr:
    """Sprite with a colour layer `c` (float RGB), its alpha `a` and a separate shadow alpha `s`."""
    def __init__(self, c, a, s=None):
        self.c = np.asarray(c, np.float32); self.a = np.asarray(a, np.float32)
        self.s = np.zeros_like(self.a) if s is None else np.asarray(s, np.float32)

    @property
    def size(self): return self.a.shape[1], self.a.shape[0]

    def copy(self): return Spr(self.c.copy(), self.a.copy(), self.s.copy())

    def pad(self, l, t, r, b):
        p = ((t, b), (l, r))
        return Spr(np.pad(self.c, p + ((0, 0),)), np.pad(self.a, p), np.pad(self.s, p))

    def bbox(self, shadow=False):
        m = (self.a > .1) | ((self.s > .03) if shadow else False)
        y = np.nonzero(m.any(1))[0]; x = np.nonzero(m.any(0))[0]
        return x[0], y[0], x[-1] + 1, y[-1] + 1

    def crop(self, b):
        x0, y0, x1, y1 = b
        return Spr(self.c[y0:y1, x0:x1], self.a[y0:y1, x0:x1], self.s[y0:y1, x0:x1])

    def trim(self): return self.crop(self.bbox(True))

    def solid(self):
        return Image.fromarray(np.dstack([np.clip(self.c, 0, 255), np.clip(self.a, 0, 1) * 255]).round().astype(np.uint8), "RGBA")

    def scale(self, k, ky=None):
        w, h = self.size; n = (max(1, round(w * k)), max(1, round(h * (ky or k))))
        im = np.asarray(self.solid().resize(n, Image.LANCZOS), np.float32)
        s = np.asarray(Image.fromarray(self.s).resize(n, Image.BILINEAR))
        return Spr(im[..., :3], im[..., 3] / 255, s)

    def flip(self): return Spr(self.c[:, ::-1], self.a[:, ::-1], self.s[:, ::-1])

    def rot(self, deg):
        im = np.asarray(self.solid().rotate(deg, Image.BICUBIC, expand=True), np.float32)
        return Spr(im[..., :3], im[..., 3] / 255)

    def over(self, o, x, y):
        """Paste sprite `o` on top at x,y; grows the canvas if needed. Returns (sprite, dx, dy) offsets."""
        x, y = int(round(x)), int(round(y)); w, h = self.size; ow, oh = o.size
        l, t = max(0, -x), max(0, -y); r, b = max(0, x + ow - w), max(0, y + oh - h)
        n = self.pad(l, t, r, b); x += l; y += t
        sl = (slice(y, y + oh), slice(x, x + ow)); A = o.a[..., None]
        # the pasted shadow falls on what is already there
        k = 1 - o.s[..., None] * .8
        n.c[sl] = np.where(n.a[sl][..., None] > .5, n.c[sl] * k, n.c[sl])
        na = o.a + n.a[sl] * (1 - o.a)
        n.c[sl] = np.where(na[..., None] > 0, (o.c * A + n.c[sl] * n.a[sl][..., None] * (1 - A)) / np.maximum(na, 1e-4)[..., None], n.c[sl])
        n.a[sl] = na
        n.s[sl] = np.maximum(n.s[sl], o.s)
        return n, l, t

    def image(self):
        """Flatten: soft bluish shadow under the colour layer."""
        a = np.clip(self.a, 0, 1); s = np.clip(self.s, 0, 1) * (1 - a); t = a + s
        c = (self.c * a[..., None] + np.array([26, 32, 48]) * s[..., None]) / np.maximum(t, 1e-4)[..., None]
        return Image.fromarray(np.dstack([np.clip(c, 0, 255), t * 255]).round().astype(np.uint8), "RGBA")


SH = .46  # opacity of cast shadows


def key(path, box=None, shadow=None, bg=None, hole=None):
    """Key a Reiner BMP: flat background -> alpha, constant dark shadow colour -> soft shadow layer."""
    im = Image.open(path).convert("RGB")
    if box: im = im.crop(box)
    a = np.asarray(im).astype(np.int32); h, w = a.shape[:2]
    v, n = np.unique(a.reshape(-1, 3), axis=0, return_counts=True)
    k = np.array(bg) if bg is not None else v[np.argmax(n)]
    d = np.abs(a - k).sum(2); b = d <= 14
    for c in v[n > max(150, h * w * .004)]:           # sheet separators and masks: red, teal
        if (c[0] > 235 and c[1] < 60 and c[2] < 60) or (c[0] < 10 and c[1] > 120 and c[2] > 120): b |= np.abs(a - c).sum(2) <= 6
    if shadow is None:
        o = [i for i in np.argsort(-n)[:12] if v[i].max() < 62 and n[i] > 60]
        shadow = v[o[0]] if o else None
    sh = np.zeros_like(b)
    if shadow is not None and shadow is not False:
        m = np.abs(a - np.array(shadow)).sum(2) <= 5
        reach = dil(b) & m
        while True:
            nx = dil(reach) & m
            if (nx == reach).all(): break
            reach = nx
        sh = reach
    out = b | sh; solid = ~out
    edge = solid & dil(b); inner = solid & ~edge
    c = a.astype(np.float32); al = solid.astype(np.float32)
    # background spill: pull edge colours from the inside, fade pixels that are mostly background
    acc = np.zeros_like(c); cnt = np.zeros((h, w), np.float32)
    P = np.pad(c * inner[..., None], ((1, 1), (1, 1), (0, 0))); Q = np.pad(inner.astype(np.float32), 1)
    for dy in (0, 1, 2):
        for dx in (0, 1, 2): acc += P[dy:dy + h, dx:dx + w]; cnt += Q[dy:dy + h, dx:dx + w]
    av = acc / np.maximum(cnt, 1)[..., None]; has = edge & (cnt > 0)
    kv = k.astype(np.float32); near = d < 150
    ku = kv - kv.mean(); tint = ((c - c.mean(2, keepdims=True)) @ ku) / max(1, np.linalg.norm(ku))
    ti = ((av - av.mean(2, keepdims=True)) @ ku) / max(1, np.linalg.norm(ku))
    bad = has & (near | (tint > ti + 10))
    c[bad] = av[bad]; al[edge & near] = np.clip(d / 150, .25, 1)[edge & near]
    s = blur((dil(sh, 1) & ~b | sh).astype(np.float32), .9) * SH if sh.any() else np.zeros((h, w), np.float32)
    return Spr(c, al, s)


def cast(spr, dx=.16, h=.42, op=SH):
    """Synthesize a cast shadow to the right for sprites that ship without one."""
    w, H = spr.size; pad = int(w * dx) + 6
    p = spr.pad(0, 0, pad, 6); m = p.solid().getchannel("A"); x0, y0, x1, y1 = spr.bbox()
    out = np.zeros(p.a.shape, np.float32)
    for i in range(0, pad - 4, 2):
        sh = np.roll(np.asarray(m, np.float32) / 255, (int(-(i / pad) * (y1 - y0) * .12) + 2, i), (0, 1)); sh[:, :i] = 0; sh[-1:] = 0
        sh[: int(y0 + (y1 - y0) * h)] = 0; sh[y1 + 3:] = 0
        out = np.maximum(out, sh)
    p.s = np.maximum(p.s, blur(out, 1.6) * op)
    return p


def recolor(c, m, rgb, g=1.0, mix=1.0):
    """Tint pixels in mask m to rgb while keeping the relative light and texture."""
    m = np.asarray(m, np.float32)
    if m.sum() < 1: return c
    l = lum(c); k = (l / max(1, (l * m).sum() / m.sum())) ** g
    t = np.clip(k[..., None] * np.array(rgb, np.float32), 0, 255)
    return c + (t - c) * (m * mix)[..., None]


def grade(c, sat=1.0, mul=(1, 1, 1), gam=1.0):
    l = lum(c)[..., None]; c = l + (c - l) * sat
    return 255 * np.clip(c * np.array(mul, np.float32) / 255, 0, 1) ** gam


def polymask(size, polys):
    im = Image.new("L", size, 0); d = ImageDraw.Draw(im)
    for p in polys: d.polygon([tuple(q) for q in p], fill=255)
    return np.asarray(im, np.float32) / 255


SNOW = np.array([224, 231, 241], np.float32)


def snow(spr, roof=None, amount=.55, seed=1, cell=26, ledge=3, ledge_amt=.8, eave=True, per=0):
    """Patchy snow. On `roof` (mask) it settles near ridges and on lighter tiles; elsewhere on every upper edge."""
    h, w = spr.a.shape; c = spr.c; l = lum(c); sol = spr.a > .5
    def nz(c, sd, o):                                                        # `per` = horizontal period for tileable sprites
        return np.tile(noise(max(h, 64), per, c, sd, o, True)[:h], (1, w // per + 1))[:, :w] if per else noise(h, w, c, sd, o)
    n = nz(cell, seed, 4); f = nz(4, seed + 7, 2)
    cov = np.zeros((h, w), np.float32)
    if roof is not None:
        r = (roof > .5) & sol
        run = np.zeros((h, w), np.float32); acc = np.zeros(w, np.float32)     # depth below the roof's upper edge
        for y in range(h): acc = np.where(r[y], acc + 1, 0); run[y] = acc
        H = max(8, float(run.max()))
        lo = blur(np.where(r, l, 0), 6) / np.maximum(blur(r.astype(np.float32), 6), .05)
        rel = np.clip((l - lo) / 30, -1, 1)
        v = n * 1.0 + (f - .5) * .28 + rel * .20 + .30 * np.exp(-run / (H * .22)) - .16 * run / H
        cov = smooth(v, 1.06 - amount - .14, 1.06 - amount + .11) * r
        if eave:                                                             # drooping edge of snow along the eaves
            low = r & ~np.vstack([r[3:], np.zeros((3, w), bool)])
            cov = np.maximum(cov, low * smooth(nz(12, seed + 3, 2), .40, .56) * .9)
    if ledge:
        up = np.zeros((h, w), np.float32); s2 = spr.a > .4; ln = nz(9, seed + 11, 2)
        for i in range(1, ledge + 1):
            sky = np.vstack([np.ones((i, w), bool), ~s2[:-i]]) if i < h else s2
            up = np.maximum(up, (sky & s2) * smooth(ln, .62 - ledge_amt * .4 + .05 * i, .72 - ledge_amt * .4 + .05 * i))
        cov = np.maximum(cov, up * .95)
    cov = np.maximum(cov, 0)
    # lit from the upper left; keep a trace of the texture and a cool shaded lower lip
    relief = blur(cov, 1.0); gy = np.roll(relief, 1, 0) - np.roll(relief, -1, 0); gx = np.roll(relief, 1, 1) - np.roll(relief, -1, 1)
    sh = 1 + np.clip((l - blur(l, 3)) / 255 * .75, -.12, .07) + (n - .5) * .22 - np.clip(gy + gx * .5, -.12, .22) * .9 + (f - .5) * .05
    t = np.clip(SNOW * sh[..., None], 0, 250)
    lipm = np.clip(np.roll(cov, 2, 0) - cov, 0, 1) * .28 * sol
    spr.c = c * (1 - lipm)[..., None] * (1 - cov[..., None]) + t * cov[..., None]
    return spr


def tree_snow(spr, amount=.5, seed=1, thin=False):
    """Snow on foliage: the upper side of every clump/branch."""
    h, w = spr.a.shape; l = lum(spr.c); s = (spr.a > .5)
    d = blur(l, 1.0) - np.roll(blur(l, 1.6), -3, 0)                         # brighter than what lies below = top of a clump
    sky = s & ~np.vstack([np.zeros((1, w), bool), s[:-1]])
    n = noise(h, w, 16, seed, 3); f = noise(h, w, 2, seed + 5, 1)
    x0, y0, x1, y1 = spr.bbox(); yy = (np.arange(h) - y0)[:, None] / (y1 - y0)
    v = d / (10 + l.std() * .5) * .35 + n * .8 + f * .45 - yy * .30 + sky * (.45 if thin else .35)
    cov = smooth(v, 1.42 - amount, 1.62 - amount) * s
    cov[int(y0 + (y1 - y0) * .9):] *= .3
    t = SNOW * (0.86 + .16 * f)[..., None]
    spr.c = spr.c * (1 - cov[..., None]) + t * cov[..., None]
    return spr


def save_png(im, path, colors=0):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if colors: im = im.quantize(colors, Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE) if colors < 0 else quant(im, colors)
    im.save(path, optimize=True)


def quant(im, colors=256):
    """Palette quantise RGBA cleanly: a few entries for the shadow ramp, the rest for opaque colours."""
    a = np.asarray(im).astype(np.int32); al = a[..., 3]
    op = al >= 200; lv = np.clip((al + 6) // 12, 0, 16)                       # 17 alpha steps
    ns = colors - 18 - 48
    px = a[op][:, :3]
    if len(px) == 0: return im
    side = int(np.ceil(np.sqrt(len(px)))); buf = np.zeros((side * side, 3), np.uint8); buf[:len(px)] = px; buf[len(px):] = px[0]
    q = Image.fromarray(buf.reshape(side, side, 3), "RGB").quantize(ns, Image.Quantize.MEDIANCUT, kmeans=2, dither=Image.Dither.NONE)
    pal = q.getpalette()[:ns * 3]; pal += [0] * (ns * 3 - len(pal)); idx = np.zeros(al.shape, np.uint8) + ns
    idx[op] = np.asarray(q).reshape(-1)[:len(px)]
    sh = (~op) & (al > 5); dark = sh & (a[..., :3].sum(2) < 170)
    pal2 = [(26, 32, 48, 0)] + [(26, 32, 48, min(255, i * 12)) for i in range(1, 18)]
    idx[dark] = ns + lv[dark]
    ed = sh & ~dark                                                            # antialiased coloured edges: 12 tones x 4 alphas
    extra = [(0, 0, 0, 0)] * 48
    if ed.any():
        e = a[ed]; eb = np.zeros((1, max(len(e), 1), 3), np.uint8); eb[0] = e[:, :3]
        qe = Image.fromarray(eb, "RGB").quantize(12, Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE); pe = (qe.getpalette() + [0] * 36)[:36]
        st = np.clip(e[:, 3] // 50, 0, 3); ei = np.asarray(qe)[0]
        idx[ed] = ns + 18 + ei * 4 + st
        extra = [(pe[i * 3], pe[i * 3 + 1], pe[i * 3 + 2], (30, 75, 125, 175)[k]) for i in range(12) for k in range(4)]
    out = Image.fromarray(idx, "P"); rgb = pal[:ns * 3]; alp = [255] * ns
    for r, g, b, t in pal2 + extra: rgb += [r, g, b]; alp.append(t)
    out.putpalette(rgb); out.info["transparency"] = bytes(alp)
    return out


def dump(obj, path):
    with open(path, "w") as f: json.dump(obj, f, separators=(",", ":"), default=int)
