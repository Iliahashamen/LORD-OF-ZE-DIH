"""Frames of the minimap and of the big map, one per city and made of its country, carved from height maps: frozen wood and iron under snow, mossy trunks with
mushrooms, burnt rock with fire in its cracks and copper gears.
Everything stays inside the picture: there is an empty margin of M all round, so no corner piece is ever cut.  python3 tools/map_frames.py"""
import os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as gf, zoom
O = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../assets/ui/"); N = 1152
Y, X = np.mgrid[0:N, 0:N].astype(np.float32); X += .5; Y += .5
# the picture is the same in all four quarters: u, v are measured from the nearest corner
U, V = np.minimum(X, N - X), np.minimum(Y, N - Y)
S = lambda a, b, v: (lambda q: q * q * (3 - 2 * q))(np.clip((v - a) / (b - a), 0, 1))
GOLD = np.array([206, 158, 74.])


def noise(s, seed): r = np.random.default_rng(seed); k = int(N / s) + 3; a = r.random((k, k)).astype(np.float32); return zoom(a, N / (k - 1) * 1.05, order=3)[:N, :N]
def streak(s, l, seed): r = np.random.default_rng(seed); a = r.random((int(N / s) + 3, int(N / l) + 3)).astype(np.float32); return zoom(a, (N / (a.shape[0] - 1) * 1.05, N / (a.shape[1] - 1) * 1.05), order=3)[:N, :N]


class Frame:
    """One size of frame: k is the width of everything, 1 on the small map, less on the big one."""
    def __init__(s, k):
        s.k = k; s.B = .098 * N * k; s.C = .094 * N * k; s.M = s.C - s.B / 2            # C: the corner pieces sit here, on the middle of both beams
        s.side = U < V; d = np.minimum(U, V) - s.M; s.d = d; s.t = d / s.B; s.run = (np.where(s.side, Y, X) - N / 2) / s.B      # across 0..1, along from the middle
        s.h = np.zeros((N, N), np.float32); s.col = np.zeros((N, N, 3), np.float32); s.a = ((d >= 0) & (d <= s.B)).astype(np.float32); s.met = np.zeros((N, N), np.float32); s.glow = np.zeros((N, N, 3), np.float32)
        s.cu, s.cv = (U - s.C) / s.B, (V - s.C) / s.B; s.r = np.hypot(s.cu, s.cv); s.ang = np.arctan2(s.cv, s.cu)

    def put(s, m, h, col, met=1.):
        m = np.clip(m, 0, 1); s.h = s.h * (1 - m) + h * m; s.col = s.col * (1 - m[..., None]) + np.broadcast_to(col, s.col.shape) * m[..., None]; s.met = s.met * (1 - m) + met * m; s.a = np.maximum(s.a, m)

    def rim(s, col=GOLD, w=.085):                                                          # a round bar along both edges
        for c in (w, 1 - w): q = (s.t - c) / w; s.put((np.abs(q) < 1) * 1., 17 + 20 * np.sqrt(np.clip(1 - q * q, 0, 1)), col)

    def stud(s, cu, cv, r, col, up=15, run=False):
        q = np.hypot((s.run - cu), (s.t - cv)) / r if run else np.hypot(s.cu - cu, s.cv - cv) / r
        s.put(S(1.25, 1.15, q) * (q > 1) * .8, s.h * .6, s.col * .35, .2); s.put((q <= 1) * 1., s.h.max() * 0 + 46 + up * np.sqrt(np.clip(1 - q * q, 0, 1)), col)

    def save(s, name, size):
        h = gf(s.h * s.k ** .5, 1.3); gy, gx = np.gradient(h); n = np.dstack([-gx * .6, -gy * .6, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
        L = np.array([-.5, -.62, .62]); L /= np.linalg.norm(L); l = np.clip((n * L).sum(2), 0, 1); H = L + np.array([0, 0, 1]); H /= np.linalg.norm(H); sp = np.clip((n * H).sum(2), 0, 1) ** 20
        ao = np.clip(1 - (gf(h, 8) - h) * .03, .5, 1.12); rgb = (s.col * (.30 + .98 * l)[..., None] * ao[..., None] + (sp * (.05 + .42 * s.met))[..., None] * 255 + s.glow).clip(0, 255)
        a = gf(s.a, .8); line = np.clip(gf((gf(s.a, 3.0) > .03).astype(np.float32), 1.0), 0, 1) * .92; sh = np.clip(np.roll(gf(s.a, 13 * s.k), (5, 3), (0, 1)) * 1.1, 0, .62)     # a dark line around it and a soft shadow
        back = np.maximum(line, sh); al = a + back * (1 - a); c = rgb * a[..., None] + np.array([9, 8, 7.]) * (back * (1 - a))[..., None]; p = np.dstack([c, al * 255])                 # colours times their cover
        p = np.dstack([np.asarray(Image.fromarray(p[..., i].astype(np.float32)).resize((size, size), Image.LANCZOS)) for i in range(4)]); p[..., :3] /= np.maximum(p[..., 3:], 1) / 255
        Image.fromarray(p.clip(0, 255).astype(np.uint8)).save(O + f"map_{name}.png", optimize=True)


def snow(f, seed):                                            # lies on everything that looks up: both lying beams, the corner pieces; icicles hang under it
    lump = noise(46 * f.k, seed) - .5; fine = noise(13 * f.k, seed + 1) - .5; white = np.array([236, 243, 252.]) * (.93 + .10 * noise(20, seed + 2))[..., None]; B, C, M = f.B, f.C, f.M; i = np.arange(N)
    for top, x0, x1 in ((M, C, N - C), (N - M - B, C, N - C)):                             # the upper edge of a beam
        y = (Y - top) / B; w = .34 + .30 * lump + .10 * fine; on = (X > x0 + .74 * B) & (X < x1 - .74 * B) & (np.abs(X - N / 2) > .30 * B) & (y > -.10 - .10 * lump); q = y / w
        f.put(on * S(1.03, .97, q), 40 + 26 * np.sqrt(np.clip(1 - np.clip(q, 0, 1) ** 2, 0, 1)) + 4 * fine, white, .1)
        r = np.random.default_rng(seed + int(top)); xs = np.arange(x0 + .9 * B, x1 - .8 * B, .17 * B)
        for x in xs + r.uniform(-.05, .05, len(xs)) * B:                                   # icicles
            if abs(x - N / 2) < .5 * B or r.random() < .25: continue
            l = r.uniform(.14, .42) * B; y0 = top + B * .93; l = min(l, N - 4 - y0); v = (Y - y0) / l; ww = .050 * B * (1 - v.clip(0, 1)) + .5; d = np.abs(X - x) / ww
            f.put((d < 1) * (v > -.1) * (v < 1), 30 + 14 * np.sqrt(np.clip(1 - d * d, 0, 1)), np.array([196, 222, 246.]), .8)
    for cy in (C, N - C):
        for cx in (C, N - C):
            x, y = (X - cx) / B, (Y - cy) / B; w = np.sqrt(np.clip(.80 ** 2 - x * x, 0, 1)); q = (y + .86 - .25 * np.abs(x) ** 2) / (.36 + .25 * lump)
            f.put((np.abs(x) < .70) * (q > 0) * S(1.03, .97, q), 54 + 24 * np.sqrt(np.clip(1 - np.clip(q, 0, 1) ** 2, 0, 1)) + 4 * fine, white, .1)


def rizhon(k):                                                # frozen wood, laced, with forged iron corners, snow and icicles
    f = Frame(k); g = np.where(f.side, streak(170, 6, 4), streak(6, 170, 3)); q = f.t - .5; wood = np.dstack([np.interp(g, [.2, .5, .8], v) for v in ((66, 96, 122), (56, 80, 102), (54, 76, 96))])
    f.put(f.a, 20 + 14 * np.sqrt(np.clip(1 - (2 * q) ** 2, 0, 1)) + 5 * (g - .5), wood, 0.); f.rim(np.array([120, 130, 142.]), .075)
    u = f.run / .62; tri = np.abs((u % 1) - .5) * 2
    for z in (tri, 1 - tri): w = np.abs(f.t - (.28 + .44 * z)) / .055; f.put((w < 1) * (np.abs(q) < .30) * 1., 33 + 9 * np.sqrt(np.clip(1 - w * w, 0, 1)), np.array([186, 176, 156.]), .0)
    iron = lambda m: np.array([100, 110, 124.]) * (.80 + .35 * noise(34, 12))[..., None]
    band = S(.36, .345, np.abs(f.run)) * (np.abs(q) < .56); f.put(band, 42 + 4 * S(.36, .28, np.abs(f.run)) * S(.56, .50, np.abs(q)), iron(0))
    for c in (-.2, .2): f.stud(c, .5, .085, np.array([196, 190, 176.]), run=True)
    e = np.maximum(np.maximum(np.abs(f.cu), np.abs(f.cv)), (np.abs(f.cu) + np.abs(f.cv)) * .74); f.put(S(.81, .795, e), 44 + 8 * S(.81, .70, e) - 5 * S(.60, .57, e), iron(0))
    f.stud(0, 0, .25, GOLD, 24); snow(f, 21); return f


def shroom(f, x, y, r, cap):                                  # a toadstool from the front: stem, cap, white spots
    x, y = (X - x) / r, (Y - y) / r; w = .30 + .10 * np.clip(y, 0, 1); q = np.abs(x) / w
    f.put((q < 1) * (y > -.1) * (y < .95), 58 + 20 * np.sqrt(np.clip(1 - q * q, 0, 1)) * r / 60, np.array([226, 208, 172.]), 0.)
    e = np.hypot(x, np.where(y < .12, (y - .12) / 1.05, (y - .12) / .22)); d = np.sqrt(np.clip(1 - e * e, 0, 1)); f.put(S(1.02, .98, e), 66 + 42 * d * r / 60, np.array(cap), .25)
    for a, b, z in ((-.05, -.55, .17), (-.55, -.22, .14), (.45, -.35, .15), (.05, -.08, .12), (.72, .0, .09)):
        q = np.hypot(x - a, (y - b) * 1.15) / z; f.put(S(1.08, .95, q), 70 + 44 * d * r / 60, np.array([246, 238, 216.]), .1)


def amsterdam(k):                                             # mossy trunks, a vine around them, toadstools at the corners
    f = Frame(k); g = np.where(f.side, streak(120, 7, 24), streak(7, 120, 23)); q = (f.t - .5) * 2; bark = np.dstack([np.interp(g, [.2, .5, .8], v) for v in ((58, 104, 142), (40, 74, 104), (24, 46, 66))])
    f.put(f.a, 10 + 30 * np.sqrt(np.clip(1 - q * q, 0, 1)) + 15 * (g - .5), bark, 0.)
    m = noise(52 * k, 61) * .7 + noise(13 * k, 62) * .45; up = np.where(f.side, 0., np.where(Y < N / 2, .5 - f.t, f.t - .5)) * .5; green = np.dstack([np.interp(noise(9, 63), [.2, .8], v) for v in ((58, 104), (80, 128), (34, 52))])
    f.put(S(.66, .74, m + up) * f.a, f.h + 9 + 9 * noise(8, 64), green, 0.)
    for ph, c in ((0., (62, 98, 42)),):                             # the vine and its leaves
        w = np.abs(f.t - .5 - .34 * np.sin(f.run / .62 * np.pi + ph)) / .055; f.put((w < 1) * f.a, 46 + 11 * np.sqrt(np.clip(1 - w * w, 0, 1)), np.array(c) * 1., .1)
    u = (f.run / 1.24 + .25) % 1 - .5; v = (f.t - .5) / 1.24; lf = np.hypot(u * 1.0, (v - .05) * 2.1) / .17; f.put(S(1.02, .96, lf), 54 + 12 * (1 - lf).clip(0, 1) - 5 * (np.abs(v - .05) < .010), np.array([104, 156, 58.]), .15)
    r = f.r / .74 + .10 * (noise(30, 71) - .5); f.put(S(1.0, .97, r), 44 + 12 * np.sqrt(np.clip(1 - r * r, 0, 1)) + 7 * noise(8, 72), green * .8, 0.)
    B, C = f.B, f.C
    for i, (cx, cy) in enumerate(((C, C), (N - C, C), (C, N - C), (N - C, N - C))):
        s = 1 if cx < N / 2 else -1; red, grn = (186, 44, 34), (74, 132, 46)
        if i in (1, 2): red, grn = grn, red
        shroom(f, cx + s * .40 * B, cy + .22 * B, .34 * B, grn); shroom(f, cx - s * .10 * B, cy - .02 * B, .60 * B, red)
    return f


def bomboklat(k):                                             # burnt rock with fire in its cracks, a whole copper gear at each corner
    f = Frame(k); q = (f.t - .5) * 2; n = noise(40 * k, 43) * .6 + noise(14 * k, 44) * .4; r = np.random.default_rng(9); P = r.random((int(230 / k), 2)) * N; d1 = np.full((N, N), 1e9, np.float32); d2 = d1.copy()
    for x, y in P: d = np.hypot(X - x, Y - y); d2 = np.where(d < d1, d1, np.minimum(d2, d)); d1 = np.minimum(d1, d)
    c = (d2 - d1) / (.065 * f.B) + 1.6 * (n - .5); on = f.a * 1.; f.put(f.a, 14 + 26 * np.sqrt(np.clip(1 - q ** 4, 0, 1)) * S(.0, 1.6, c) + 16 * n, np.array([70, 60, 56.]) * (.65 + .8 * n)[..., None], .1)
    f.rim(np.array([104, 92, 86.]), .06); fire = S(1.3, .1, c) * (np.abs(q) < .84) * on * (.55 + .6 * noise(90 * k, 47)); f.glow = gf(fire, 1.2)[..., None] * np.array([225, 92, 16.]) + gf(fire, 9 * k)[..., None] * np.array([150, 44, 6.])
    r = f.r / .80; edge = .86 + .13 * S(-.25, .25, np.sin(f.ang * 12)); br = np.array([190, 112, 62.]) * (.80 + .35 * noise(50, 45))[..., None]; gear = S(.008, -.012, r - edge); f.glow *= (1 - gear)[..., None]
    f.put(gear, 47 + 8 * S(.10, .03, np.abs(r - .70)) - 14 * S(.02, -.03, r - .58), br * (1 - .66 * S(.58, .55, r))[..., None])
    spoke = S(.085, .07, np.minimum(np.abs(f.cu), np.abs(f.cv)) / .80) * (r < .60); f.put(spoke, 50., br * .95); hub = S(.27, .255, r); f.put(hub, 54 + 14 * np.sqrt(np.clip(1 - (r / .27) ** 2, 0, 1)), np.array([224, 110, 40.])); f.glow += (hub * .35)[..., None] * np.array([255, 110, 20.]); return f


if __name__ == "__main__":
    os.makedirs("/tmp/look", exist_ok=True); W = Image.new("RGB", (1560, 1040), (178, 190, 204))
    for i, f in enumerate((rizhon, amsterdam, bomboklat)):
        for j, (k, suf, size) in enumerate(((1., "", 512), (.55, "_big", 1024))): f(k).save(f.__name__ + suf, size); q = Image.open(O + f"map_{f.__name__}{suf}.png").resize((510, 510), Image.LANCZOS); W.paste(q, (i * 520 + 5, j * 520 + 5), q)
    W.save("/tmp/look/fr.png")
