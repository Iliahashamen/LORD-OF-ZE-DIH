"""Frames of the minimap and of the big map, one per city, carved from height maps: wood and iron, brass and rope, steel and gears.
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
        s.h = np.zeros((N, N), np.float32); s.col = np.zeros((N, N, 3), np.float32); s.a = ((d >= 0) & (d <= s.B)).astype(np.float32); s.met = np.zeros((N, N), np.float32)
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
        ao = np.clip(1 - (gf(h, 8) - h) * .03, .5, 1.12); rgb = (s.col * (.30 + .98 * l)[..., None] * ao[..., None] + (sp * (.05 + .42 * s.met))[..., None] * 255).clip(0, 255)
        a = gf(s.a, .8); line = np.clip(gf((gf(s.a, 3.0) > .03).astype(np.float32), 1.0), 0, 1) * .92; sh = np.clip(np.roll(gf(s.a, 13 * s.k), (5, 3), (0, 1)) * 1.1, 0, .62)     # a dark line around it and a soft shadow
        back = np.maximum(line, sh); al = a + back * (1 - a); c = rgb * a[..., None] + np.array([9, 8, 7.]) * (back * (1 - a))[..., None]; p = np.dstack([c, al * 255])                 # colours times their cover
        p = np.dstack([np.asarray(Image.fromarray(p[..., i].astype(np.float32)).resize((size, size), Image.LANCZOS)) for i in range(4)]); p[..., :3] /= np.maximum(p[..., 3:], 1) / 255
        Image.fromarray(p.clip(0, 255).astype(np.uint8)).save(O + f"map_{name}.png", optimize=True)


def rizhon(k):                                                # carved wood, laced, with forged iron corners
    f = Frame(k); g = np.where(f.side, streak(170, 6, 4), streak(6, 170, 3)); q = f.t - .5; wood = np.dstack([np.interp(g, [.2, .5, .8], v) for v in ((70, 112, 146), (42, 74, 100), (26, 46, 64))])
    f.put(f.a, 20 + 14 * np.sqrt(np.clip(1 - (2 * q) ** 2, 0, 1)) + 5 * (g - .5), wood, 0.); f.rim(np.array([120, 122, 126.]), .075)
    u = f.run / .62; tri = np.abs((u % 1) - .5) * 2
    for z in (tri, 1 - tri): w = np.abs(f.t - (.28 + .44 * z)) / .055; f.put((w < 1) * (np.abs(q) < .30) * 1., 33 + 9 * np.sqrt(np.clip(1 - w * w, 0, 1)), np.array([196, 168, 122.]), .0)
    iron = lambda m: np.array([104, 109, 118.]) * (.80 + .35 * noise(34, 12))[..., None]
    band = S(.36, .345, np.abs(f.run)) * (np.abs(q) < .56); f.put(band, 42 + 4 * S(.36, .28, np.abs(f.run)) * S(.56, .50, np.abs(q)), iron(0))
    for c in (-.2, .2): f.stud(c, .5, .085, np.array([196, 190, 176.]), run=True)
    e = np.maximum(np.maximum(np.abs(f.cu), np.abs(f.cv)), (np.abs(f.cu) + np.abs(f.cv)) * .74); f.put(S(.81, .795, e), 44 + 8 * S(.81, .70, e) - 5 * S(.60, .57, e), iron(0))
    for cu in (-.47, .47):
        for cv in (-.47, .47): f.stud(cu, cv, .095, np.array([200, 194, 180.]), 13)
    f.stud(0, 0, .25, GOLD, 24); return f


def amsterdam(k):                                             # brass with a ship's rope, a compass star at each corner
    f = Frame(k); q = (f.t - .5) / .30; f.put(f.a, 12., np.array([60, 44, 24.]), .1); tw = np.sin((f.run / .36 + q * .42) * np.pi)
    f.put((np.abs(q) < 1) * 1., 14 + 26 * np.sqrt(np.clip(1 - q * q, 0, 1)) + 9 * np.abs(tw) ** .55, np.array([186, 154, 106.]) * (.50 + .50 * np.abs(tw) ** .5)[..., None], .0); brass = GOLD * (.88 + .22 * noise(60, 31))[..., None]; f.rim(brass, .095)
    r = f.r / .80; f.put(S(1.0, .985, r), 46 + 9 * S(.11, .03, np.abs(r - .89)) + 2 * S(.78, .2, r), brass * (1 - .62 * S(.80, .77, r))[..., None]); st = np.abs(np.cos(f.ang * 2)) ** 7
    for a, w, m in ((np.abs(np.sin(f.ang * 2)) ** 9, .50, .78), (st, .70, 1.05)): R = .13 + (w - .13) * a; f.put(S(.0, -.03, r - R), 52 + 15 * (1 - r / np.maximum(R, .05)).clip(0, 1), np.array([232, 196, 112.]) * m)
    return f


def bomboklat(k):                                             # steel with a copper pipe, a whole gear at each corner
    f = Frame(k); f.put(f.a, 20 + 6 * S(.0, .1, f.t) * S(1, .9, f.t), np.array([74, 76, 84.]) * (.8 + .4 * noise(40, 43))[..., None], .5); f.rim(np.array([128, 124, 120.]), .07); q = (f.t - .5) / .21
    f.put((np.abs(q) < 1) * 1., 22 + 28 * np.sqrt(np.clip(1 - q * q, 0, 1)), np.array([186, 106, 62.]) * (.85 + .25 * noise(30, 44))[..., None])
    w = np.abs((f.run / 1.25 + .5) % 1 - .5) * 1.25; f.put(S(.13, .115, w) * (np.abs(f.t - .5) < .30), 50 + 5 * S(.13, .07, w), GOLD * .92)
    r = f.r / .80; edge = .86 + .13 * S(-.25, .25, np.sin(f.ang * 12)); br = GOLD * (.86 + .25 * noise(50, 45))[..., None]; f.put(S(.008, -.012, r - edge), 47 + 8 * S(.10, .03, np.abs(r - .70)) - 14 * S(.02, -.03, r - .58), br * (1 - .66 * S(.58, .55, r))[..., None])
    spoke = S(.085, .07, np.minimum(np.abs(f.cu), np.abs(f.cv)) / .80) * (r < .60); f.put(spoke, 50., br * .95); f.put(S(.27, .255, r), 54 + 14 * np.sqrt(np.clip(1 - (r / .27) ** 2, 0, 1)), np.array([214, 120, 70.])); return f


if __name__ == "__main__":
    os.makedirs("/tmp/look", exist_ok=True); W = Image.new("RGB", (1560, 1040), (178, 190, 204))
    for i, f in enumerate((rizhon, amsterdam, bomboklat)):
        for j, (k, suf, size) in enumerate(((1., "", 512), (.55, "_big", 1024))): f(k).save(f.__name__ + suf, size); q = Image.open(O + f"map_{f.__name__}{suf}.png").resize((510, 510), Image.LANCZOS); W.paste(q, (i * 520 + 5, j * 520 + 5), q)
    W.save("/tmp/look/fr.png")
