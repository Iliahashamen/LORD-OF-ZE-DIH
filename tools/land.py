"""Paints the ground textures: colour plus height (alpha), lit from the left of the screen like the houses. All tile. python3 tools/land.py [name…] -> assets/hd/terrain/*.pic"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter as gf, map_coordinates
N = 1024; A = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../assets/hd/terrain/"); R = np.random.default_rng(7)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); C = lambda *c: np.array(c, float) / 255
g = lambda a, r: gf(a, r, mode="wrap")


def noise(lo, hi=None, p=1.7, seed=0, sx=1., sy=1.):
    """Tiling noise with waves between lo and hi pixels, mean 0, deviation 1."""
    r = np.random.default_rng(seed); f = np.fft.fft2(r.normal(size=(N, N))); k = np.hypot(np.fft.fftfreq(N)[None] * sx, np.fft.fftfreq(N)[:, None] * sy); k[0, 0] = 1
    m = k ** -p * (k < 1 / lo); m = m * (k > 1 / hi) if hi else m; m[0, 0] = 0; n = np.fft.ifft2(f * m).real; return (n - n.mean()) / n.std()


def unit(h): a, b = np.percentile(h, (.5, 99.5)); return np.clip((h - a) / (b - a), 0, 1)


def light(h, k):
    """Slope towards the light: screen left is map (-1, +1)."""
    gy, gx = np.gradient(np.pad(h, 2, "wrap")); return np.clip(((gx - gy) / 1.414)[2:-2, 2:-2] * k, -1, 1)


def warp(a, k, seed):
    y, x = np.mgrid[0:N, 0:N].astype(float); return map_coordinates(a, [y + noise(30, 260, 1.8, seed) * k, x + noise(30, 260, 1.8, seed + 1) * k], order=1, mode="grid-wrap")


def cells(n, seed, jitter=.9):
    """Tiling Voronoi: distance to the nearest edge, id of the cell, position inside."""
    r = np.random.default_rng(seed); k = np.stack(np.meshgrid(np.arange(n), np.arange(n)), -1).reshape(-1, 2); p = (k + .5 + (r.random((n * n, 2)) - .5) * jitter) * N / n
    q = np.concatenate([p + np.array([a, b]) * N for a in (-1, 0, 1) for b in (-1, 0, 1)]); i = np.tile(np.arange(n * n), 9)
    from scipy.spatial import cKDTree
    y, x = np.mgrid[0:N, 0:N]; x = x + noise(24, 120, 1.6, seed + 5) * 3.2; y = y + noise(24, 120, 1.6, seed + 6) * 3.2; d, j = cKDTree(q).query(np.stack([x, y], -1).reshape(-1, 2), k=3)
    a, b, c = (q[j[:, t]] for t in range(3)); P = np.stack([x, y], -1).reshape(-1, 2); e = lambda u, v: np.abs(((u + v) / 2 - P) @ np.array([1, 0]) * (v - u)[:, 0] * 0 + np.einsum("ij,ij->i", (u + v) / 2 - P, (v - u) / (np.linalg.norm(v - u, axis=1, keepdims=True) + 1e-9)))
    return np.minimum(e(a, b), e(a, c)).reshape(N, N), i[j[:, 0]].reshape(N, N), (P - a).reshape(N, N, 2)


def save(n, c, h, q=84):
    c = np.clip(c, 0, 1); a = .25 + .75 * np.clip(h, 0, 1); im = Image.fromarray((np.dstack([c, a]) * 255 + .5).astype("u1")); im.save(A + n + ".pic", "WEBP", quality=q, method=6, alpha_quality=70); print(n, im.size, os.path.getsize(A + n + ".pic") // 1024, "KB", c.reshape(-1, 3).mean(0).round(2))


def snow():
    """Wind-blown drifts: long soft waves with a sharp lee side, fine crust on top."""
    d = unit(warp(noise(40, 420, 1.9, 1, 1.5, .8), 9, 3)); w = unit(warp(noise(14, 90, 1.5, 11, 1.9, .7), 6, 13)); f = noise(2.2, 12, .9, 21); h = .62 * d + .30 * w
    l = light(g(h, 1.2), 26) * .55 + light(g(h, 5), 60) * .45 + light(f, .05) * .5; lo = ss(.55, .15, g(h, 3))
    c = C(226, 232, 242)[None, None] * np.ones((N, N, 1)); c = c + np.clip(l, 0, 1)[..., None] * C(34, 30, 20) - np.clip(-l, 0, 1)[..., None] * C(86, 70, 44); c = c - lo[..., None] * C(22, 16, 6)
    save("snow", c, unit(h + .05 * f), 84)


def stones(h, c, n, lo, hi, tone, seed):
    """Loose pebbles with a lit and a dark side."""
    r = np.random.default_rng(seed); H = np.zeros((N, N)); K = np.zeros((N, N, 3)); M = np.zeros((N, N)); S = np.zeros((N, N))
    for _ in range(n):
        x, y = r.integers(0, N, 2); s = lo + (hi - lo) * r.random() ** 2.5; t = r.random() * 3.14; e = .6 + .3 * r.random(); m = int(s * 2) + 3; yy, xx = np.mgrid[-m:m + 1, -m:m + 1]; u = xx * np.cos(t) + yy * np.sin(t); v = (-xx * np.sin(t) + yy * np.cos(t)) / e
        d = np.abs(u / s) ** 2.4 + np.abs(v / s) ** 2.4; a = ss(1.12, .8, d); ix = np.ix_((yy[:, 0] + y) % N, (xx[0] + x) % N); bump = np.sqrt(np.clip(1 - d, 0, 1)); lit = np.clip((-xx + yy) / s * .55, -1, 1) * (1 - .3 * bump)
        sh = ss(1.25, .7, np.abs((u - .35 * s) / s / 1.15) ** 2 + np.abs((v + .35 * s) / s / 1.15) ** 2); S[ix] = np.maximum(S[ix], sh * .5); col = tone * (.75 + .5 * r.random()) * (.92 + .38 * lit)[..., None] + np.array([.03, .02, 0]) * r.normal()
        K[ix] = K[ix] * (1 - a[..., None]) + col * a[..., None]; M[ix] = np.maximum(M[ix] * (1 - a), a); H[ix] = np.maximum(H[ix], bump * s / hi * .5)
    c = c * (1 - S * (1 - M))[..., None]; return h + H, c * (1 - M[..., None]) + K * M[..., None]


def earth():
    """Trodden road: packed earth, ruts, pebbles."""
    b = unit(warp(noise(16, 300, 1.7, 31), 8, 33)); f = noise(1.8, 9, .7, 35); m = noise(5, 30, 1.2, 37); h = .55 * b + .05 * m; l = light(g(h, 1.5), 22) + light(m, .22) * .7 + light(f, .09)
    c = C(124, 104, 82)[None, None] * (.84 + .30 * b + .035 * f + .05 * m)[..., None]; c = c * (1 - .18 * ss(.4, .1, b))[..., None] + np.clip(l, 0, 1)[..., None] * C(46, 40, 30) - np.clip(-l, 0, 1)[..., None] * C(44, 40, 36)
    h, c = stones(h, c, 620, 1.8, 9.5, C(140, 130, 118), 41); save("dirt", c, unit(h), 82)


def rock():
    """Old flagstones, worn round, with moss and dirt in the joints."""
    e, i, p = cells(9, 51, .75); r = np.random.default_rng(52); t = r.random(81)[i]; til = r.normal(size=(81, 2))[i] * .0016; top = ss(1.5, 11, e); m = noise(4, 60, 1.3, 55); f = noise(1.8, 8, .6, 56)
    crack = ss(.07, .0, np.abs(noise(40, 300, 1.9, 57))) * ss(.55, .8, t) * top; h = top * (.62 + .2 * t) + (p * til).sum(-1) + .018 * m - .12 * crack; l = light(g(h, .9), 7.5) + light(m, .25) * .6 + light(f, .1)
    c = C(118, 120, 128)[None, None] * (.78 + .36 * t + .05 * m + .03 * f)[..., None] * (1 + np.array([.05, 0, -.05]) * (t - .5)[..., None] * 2); c = c + np.clip(l, 0, 1)[..., None] * C(58, 56, 52) - np.clip(-l, 0, 1)[..., None] * C(64, 62, 58)
    j = (1 - ss(0, 5.5, e))[..., None]; c = c * (1 - j * .75) + C(52, 50, 48) * j * .75; c = c * (1 - .4 * crack)[..., None]; save("rock", c, unit(h), 82)


def blades(c, n, size, cols, seed, spread=.75, where=None, width=2):
    """Painted tufts: blades point up on the screen, which is (-1, -1) on the map. Later ones are lighter."""
    r = np.random.default_rng(seed); S = 2; im = Image.fromarray((np.clip(c, 0, 1) * 255).astype("u1")).resize((N * S, N * S), Image.BICUBIC); d = ImageDraw.Draw(im); H = Image.new("L", (N * S, N * S)); dh = ImageDraw.Draw(H)
    for k in range(n):
        x, y = r.random(2) * N
        if where is not None and where[int(y), int(x)] < r.random(): continue
        q = k / n; a = np.radians(225) + r.normal() * spread; L = size * (.6 + .8 * r.random()); bx, by = x + np.cos(a) * L * .55, y + np.sin(a) * L * .55; a += r.normal() * .5; ex, ey = bx + np.cos(a) * L * .45, by + np.sin(a) * L * .45
        base = cols(int(x), int(y), q, r); dk, lt = tuple(int(255 * min(1, v * .78)) for v in base), tuple(int(255 * min(1, v * 1.12)) for v in base)
        for ox in ((0,) if L * 1.3 < x < N - L * 1.3 else (-N, 0, N)):
            for oy in ((0,) if L * 1.3 < y < N - L * 1.3 else (-N, 0, N)):
                P = [((u + ox) * S, (v + oy) * S) for u, v in ((x, y), (bx, by), (ex, ey))]; d.line(P[:2], fill=dk, width=width * S // 2 + 2); d.line(P[1:], fill=lt, width=width * S // 2); dh.line(P, fill=int(90 + 165 * q), width=width * S)
    f = lambda i: np.asarray(i.resize((N, N), Image.LANCZOS)).astype(float) / 255; return f(im), f(H)


def grass():
    b = unit(warp(noise(60, 420, 1.9, 61), 12, 63)); m = unit(noise(18, 120, 1.5, 65)); base = C(58, 72, 34)[None, None] * (.75 + .5 * m)[..., None]
    A_, B_, D = C(92, 112, 48), C(128, 132, 62), C(70, 98, 50); mix = ss(.25, .8, b)[..., None] * B_ + (1 - ss(.25, .8, b))[..., None] * A_; mix = mix + (D - A_) * ss(.5, .9, m)[..., None] * .6; clump = ss(.25, .6, unit(noise(9, 46, 1.1, 67)))
    c, h = blades(base, 64000, 13, lambda x, y, q, r: mix[y, x] * (.52 + .62 * q) * (.88 + .24 * r.random()), 68, .6, .25 + .75 * clump); h = g(h, .8) * .6 + .4 * clump
    c = c * (.90 + .20 * g(clump, 3) + light(g(clump, 4), 4) * .12)[..., None]; r = np.random.default_rng(69); im = Image.fromarray((np.clip(c, 0, 1) * 255).astype("u1")); d = ImageDraw.Draw(im)
    for _ in range(46):                # a few small flowers
        x, y = r.integers(8, N - 8, 2); k = [(226, 220, 200), (222, 190, 92), (196, 118, 128)][r.integers(0, 3)]
        for _ in range(r.integers(2, 6)): u, v = x + r.normal() * 7, y + r.normal() * 7; d.ellipse([u - 1.6, v - 1.6, u + 1.6, v + 1.6], fill=k)
    save("grass", np.asarray(im) / 255., unit(h), 80)


def field():
    """Crop rows along x: ten in one tile."""
    y = np.mgrid[0:N, 0:N][0]; wob = noise(60, 400, 1.9, 71) * 2.2; ph = ((y + wob) * 10 / N) % 1; ridge = np.sin(ph * np.pi) ** 1.3; f = noise(1.8, 9, .7, 73); m = noise(8, 50, 1.3, 75); h = ridge * .6 + .04 * m; l = light(g(h, 1.5), 15) + light(f, .1)
    c = C(104, 82, 58)[None, None] * (.66 + .42 * ridge + .05 * m + .03 * f)[..., None] + np.clip(l, 0, 1)[..., None] * C(44, 36, 26) - np.clip(-l, 0, 1)[..., None] * C(40, 36, 30); t = unit(noise(40, 300, 1.8, 77))
    cols = lambda x, y_, q, r: (C(190, 158, 74) * t[y_, x] + C(150, 142, 62) * (1 - t[y_, x])) * (.50 + .66 * q) * (.86 + .28 * r.random())
    c, H = blades(c, 46000, 15, cols, 78, .5, ss(.45, .95, ridge) * ss(-1.5, .2, m), 2); save("field", c, unit(h * .5 + g(H, .8) * .6), 80)


if __name__ == "__main__":
    for n in sys.argv[1:] or ["snow", "earth", "rock", "grass", "field"]: globals()[n]()
