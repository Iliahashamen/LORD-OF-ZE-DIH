"""Puts the painted figures (Battle for Wesnoth portraits, GPL-2.0-or-later) into the landscapes of scenes.py and writes the game's layers at 2560x1440.
Run: cast.py <work dir> <.../data/core/images/portraits> <weights dir> <panel...> [--test]"""
import sys, os, zlib
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sr
from scipy.ndimage import gaussian_filter
TEST = '--test' in sys.argv; ARG = [a for a in sys.argv[1:] if a != '--test']; WORK, POR, WT = ARG[:3]; HERE = os.path.dirname(os.path.abspath(__file__))
W, H, Z = 2560, 1440, 1.6
C = lambda *a: np.array(a, 'f4') / 255
SMALL = WT + '/realesr-general-x4v3.pth'
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
f2i = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1'))
i2f = lambda i: np.asarray(i).astype('f4') / 255
def gb(a, r): return gaussian_filter(a.astype('f4'), r, truncate=2.5)


def keep(name, f):
    p = '%s/%s.npy' % (WORK, name)
    if not os.path.exists(p): np.save(p, f())
    return np.load(p).astype('f4')


def big(a): return i2f(f2i(sr.up(a, SMALL)).resize((W, H), Image.LANCZOS)).astype('f2')


def layers(k):
    z = np.load('%s/s%d.npz' % (WORK, k)); B, F, A = (z[i].astype('f4') for i in 'BFA'); c = np.clip(B * (1 - A[..., None]) + F * A[..., None], 0, 1)
    a = np.asarray(Image.fromarray(A).resize((W, H), Image.BICUBIC)); a = ss(.12, .88, a)
    return keep('b%d' % k, lambda: big(np.clip(B, 0, 1))), keep('f%d' % k, lambda: big(c)), a


def blue(c):
    """Red cloth becomes the blue of the humans."""
    q = np.asarray(f2i(c).convert('HSV')).astype('f4'); red = np.minimum(q[..., 0], 255 - q[..., 0]); m = (np.clip((13 - red) / 5, 0, 1) * np.clip((q[..., 1] - 120) / 40, 0, 1))[..., None]
    b = q.copy(); b[..., 0] = 152; b[..., 1] *= .72; return c * (1 - m) + i2f(Image.fromarray(b.astype('u1'), 'HSV').convert('RGB')) * m


def figure(name, tint=None):
    """4x portrait as premultiplied RGBA."""
    def make():
        p = HERE + '/../../tools/src/illyos_big.png' if name == 'illyos' else POR + '/' + name + '.png'; q = i2f(Image.open(p).convert('RGBA')); a = q[..., 3]; c = q[..., :3].copy()
        k = np.maximum(a, 1e-3); cc, kk = [gb(c[..., i] * a, 2.5) for i in range(3)], gb(a, 2.5); fill = np.dstack(cc) / np.maximum(kk, 1e-3)[..., None]; c = np.where(a[..., None] > .9, c, fill)
        if tint == 'blue': c = blue(c)
        if tint == 'rust': l = c.mean(2, keepdims=True); c = (l + (c - l) * .5) * C(255, 222, 196) * .95
        if tint == 'alien': l = c.mean(2, keepdims=True); c = np.clip(np.dstack([c[..., 0] * .62 + c[..., 2] * .25, c[..., 1] * .92, c[..., 2] * .7 + c[..., 1] * .45]), 0, 1)
        r = sr.up(np.clip(c, 0, 1), SMALL); al = np.asarray(Image.fromarray(a).resize((r.shape[1], r.shape[0]), Image.BICUBIC)); al = ss(.15, .85, al); return np.dstack([r * al[..., None], al]).astype('f2')
    return keep('p_%s_%s' % (name.replace('/', '_'), tint), make)


def put(L, name, x, bottom, h, li, am, side=0., tint=None, flip=False, rot=0., rim=None, hz=None, glow=None, dark=0., sat=.92):
    """x: middle, bottom: lower edge, h: height of the whole picture, all in panel units (1600 x 900). li / am: light and shadow colour, side: -1 light from the left."""
    F, A = L; q = figure(name, tint); s = h * Z / q.shape[0]; sz = (max(2, int(q.shape[1] * s)), int(h * Z)); q = np.dstack([np.asarray(Image.fromarray(q[..., i]).resize(sz, Image.LANCZOS)) for i in range(4)])
    if glow: q = visor(q, glow, s)
    if flip: q = q[:, ::-1]
    if rot: q = np.dstack([np.asarray(Image.fromarray(q[..., i]).rotate(rot, Image.BICUBIC, expand=True)) for i in range(4)])
    a = np.clip(q[..., 3], 0, 1); c = np.clip(q[..., :3] / np.maximum(a, .02)[..., None], 0, 1); g = c.mean(-1, keepdims=True); lit = ss(.93, 1., c[..., :1]) * (1 if glow else 0); c0 = c; c = g + (c - g) * sat
    ys, xs = np.nonzero(a > .5); u = (np.arange(a.shape[1]) - xs.mean()) / (np.ptp(xs) * .5); v = np.linspace(0, 1, a.shape[0])[:, None]
    k = np.clip(.72 + .42 * u[None] * side + .10 * (1 - v), 0, 1.25)[..., None]; c = c * (am + (li - am) * k) * (1 - dark * ss(.35, 1, v)[..., None])
    if rim is not None:
        r = max(2, int(h * Z / 260)); e = np.clip(a - np.roll(np.roll(a, int(-np.sign(side) * r * 2), 1), r, 0), 0, 1); c = c + rim * gb(e, r * .8)[..., None] * (.35 + .65 * g)
    if hz is not None: c = c * (1 - hz[1]) + hz[0] * hz[1]
    c = c * (1 - lit) + c0 * lit
    X, Y = int(x * Z - a.shape[1] / 2), int(bottom * Z - a.shape[0]); x0, y0, x1, y1 = max(X, 0), max(Y, 0), min(X + a.shape[1], W), min(Y + a.shape[0], H)
    if x1 <= x0 or y1 <= y0: return
    a, c = a[y0 - Y:y1 - Y, x0 - X:x1 - X], c[y0 - Y:y1 - Y, x0 - X:x1 - X]
    # a soft shadow behind the figure lifts it off the picture
    pad = np.zeros((H, W), 'f4'); pad[y0:y1, x0:x1] = a; sh = gb(pad, h * Z / 45) * .42; dy, dx = int(h * Z / 60), int(-np.sign(side) * h * Z / 50); sh = np.roll(sh, (dy, dx), (0, 1)); sh[:dy] = 0; sh[:, :max(dx, 0)] = 0; sh[:, W + min(dx, 0):] = 0
    an = sh + A * (1 - sh); F[:] = np.where(an[..., None] > 1e-3, F * (A * (1 - sh) / np.maximum(an, 1e-3))[..., None], F); A[:] = an
    al = a[..., None]; A0 = A[y0:y1, x0:x1].copy(); an = a + A0 * (1 - a); F[y0:y1, x0:x1] = np.where(an[..., None] > 1e-3, (c * al + F[y0:y1, x0:x1] * (A0 * (1 - a))[..., None]) / np.maximum(an, 1e-3)[..., None], F[y0:y1, x0:x1]); A[y0:y1, x0:x1] = an


def visor(q, pts, s):
    h, w = q.shape[:2]; m = Image.new('L', (w, h)); d = ImageDraw.Draw(m); t = 4 * s
    for x0, y0, x1, y1, wd in pts: d.line([(x0 * t, y0 * t), (x1 * t, y1 * t)], fill=255, width=max(2, int(wd * t)))
    b = lambda r: i2f(m.filter(ImageFilter.GaussianBlur(r * t)))[..., None]; a = q[..., 3:]; c = q[..., :3]; k = b(.4)
    return np.dstack([(c * (1 - k) + C(255, 200, 96) * k + (b(2.5) * C(255, 118, 24) + b(8) * C(255, 84, 16)) * a), q[..., 3]])


def fire(L, x, y, s, glow):
    """The painted flames of the scene 5 fire, enlarged, in front of everybody."""
    F, A = L; yy, xx = np.mgrid[0:H, 0:W].astype('f4'); g = np.exp(-(((xx - x * Z) / (s * Z * 2.1)) ** 2 + ((yy - (y - s * .5) * Z) / (s * Z * 1.5)) ** 2)); F += g[..., None] * C(255, 120, 40) * glow
    at = Image.open(HERE + '/../../fx/atlas.png')
    for dx, sc, f in ((-.42, .72, 4), (.40, .78, 11), (.0, 1.15, 16)):
        im = at.crop((f % 10 * 96, 192 + f // 10 * 128, f % 10 * 96 + 96, 320 + f // 10 * 128)); q = i2f(im); r = keep('fire%d' % f, lambda: np.dstack([sr.up(q[..., :3] * q[..., 3:], SMALL), np.asarray(Image.fromarray(q[..., 3]).resize((384, 512), Image.BICUBIC))]).astype('f2'))
        w, h = int(s * sc * Z * .9), int(s * sc * Z * 1.2); r = np.dstack([np.asarray(Image.fromarray(r[..., i]).resize((w, h), Image.LANCZOS)) for i in range(4)]); X, Y = int((x + dx * s) * Z - w / 2), int(y * Z - h); y1 = min(Y + h, H); r = r[:y1 - Y]
        a = np.clip(r[..., 3:], 0, 1); F[Y:y1, X:X + w] = F[Y:y1, X:X + w] * (1 - a) + np.clip(r[..., :3], 0, 1) * 1.15; A[Y:y1, X:X + w] = np.maximum(A[Y:y1, X:X + w], a[..., 0])


K, LV, CY = 'dwarves/lord', [(117, 131, 138, 133, 4)], 'rust'
def p1(L):
    li, am, rim = C(255, 240, 214) * 1.08, C(150, 158, 182), C(255, 226, 170) * .5
    put(L, 'humans/halberdier', 300, 905, 640, li, am, .6, 'blue', rim=rim); put(L, 'humans/royal-guard', 110, 930, 620, li, am, .6, 'blue', rim=rim)
    put(L, 'humans/master-at-arms', 560, 950, 600, li, am, .6, 'blue', flip=True, rim=rim)
    put(L, 'humans/royal-warrior', 1440, 940, 640, li, am, .6, 'blue', flip=True, rim=rim)
    put(L, K, 1050, 905, 735, li, am, .7, 'blue', rim=rim)
def p2(L):
    li, am, rim = C(255, 206, 160) * 1.02, C(120, 104, 124), C(255, 150, 80) * .9; hz = (C(150, 80, 54), .28)
    for n, x, h, t, fl in (('orcs/grunt-4', 430, 420, None, 0), ('orcs/crossbowman', 90, 440, None, 0), ('humans/heavy-infantry', 690, 430, CY, 1), ('humans/halberdier', 930, 470, CY, 0), ('saurians/skirmisher', 1160, 430, 'alien', 1), ('saurians/augur', 1535, 560, 'alien', 1)):
        put(L, n, x, 760, h, li, am, .3, t, fl, rim=rim, hz=hz)
    put(L, 'orcs/warrior', 420, 905, 520, li, am, .5, rim=rim); put(L, 'orcs/sovereign', 175, 905, 680, li, am, .5, rim=rim)
    put(L, 'humans/heavy-infantry', 1010, 910, 540, li, am, -.3, CY, rim=rim, glow=[(207, 124, 216, 125, 5), (222, 126, 232, 126, 5)]); put(L, 'humans/halberdier', 745, 905, 700, li, am, .3, CY, rim=rim, glow=[(166, 190, 190, 192, 5)])
    put(L, 'saurians/skirmisher', 1330, 915, 600, li, am, -.5, 'alien', rim=C(150, 255, 200) * .8)
def p3(L):
    li, am, rim = C(255, 176, 120) * .98, C(92, 86, 116), C(255, 130, 50) * 1.
    put(L, 'orcs/grunt-5', 100, 905, 560, li, am, -.5, rim=rim); put(L, 'orcs/grunt-2', 290, 905, 620, li, am, -.5, rim=rim); put(L, 'orcs/ruler', 1445, 920, 680, li, am, -.7, flip=True, rim=rim)
    put(L, 'undead/ghoul', 1035, 900, 800, li * 1.06, am * 1.15, -.5, rim=rim, sat=.9); put(L, K, 560, 985, 560, li * 1.05, am * 1.1, .2, 'blue', rot=52, rim=rim)
def p4(L):
    put(L, K, 520, 990, 760, C(244, 244, 250), C(120, 138, 176), -.6, 'blue', rim=C(255, 250, 236) * .5)
MEN = ['spearman', 'swordsman-2', 'pikeman', 'swordsman', 'spearman-2', 'bowman', 'swordsman-3', 'sergeant', 'javelineer', 'lieutenant', 'royal-guard', 'halberdier']
def p5(L):
    F, A = L; li, am, rim = C(255, 196, 132) * 1.04, C(64, 66, 98), C(255, 160, 80) * .8
    for i, (x, y, h) in enumerate(((560, 830, 440), (1045, 905, 540), (370, 780, 430), (1235, 780, 430), (180, 800, 450), (1420, 800, 450))): put(L, 'humans/' + MEN[i], x, y, h, li * .74, am, 1 if x < 800 else -1, 'blue', (x < 800) == (i in (2, 3)), rim=rim * .5, dark=.3)
    for i, (x, y, h) in enumerate(((530, 905, 470), (1080, 905, 470), (300, 915, 520), (1310, 915, 520), (85, 925, 560), (1520, 925, 560))): put(L, 'humans/' + MEN[i + 6], x, y, h, li * .95, am, 1 if x < 800 else -1, 'blue', i in (1, 3, 5), rim=rim, dark=.35)
    put(L, K, 830, 905, 640, li * 1.08, am * 1.2, 0, 'blue', rim=rim, dark=.2); fire(L, 800, 905, 215, .34)
def snowmen(L, x, y, li, am, rim, side, w=1.):
    for i, (n, dx, h) in enumerate((('spearman', -215, 430), ('pikeman', 215, 440), ('swordsman-2', -125, 440), ('spearman-2', 130, 430))): put(L, 'humans/' + n, x + dx * w, y, h, li * .92, am, side, 'blue', rim=rim * .7)
def p6(L):
    li, am, rim = C(255, 240, 222) * 1.03, C(126, 136, 168), C(255, 236, 206) * .5
    snowmen(L, 1330, 915, li, am, rim, -.5); put(L, K, 1320, 950, 610, li, am, -.5, 'blue', flip=True, rim=rim); put(L, 'illyos', 640, 955, 800, li, am, -.5, rim=rim)
def p7(L):
    li, am, rim = C(255, 228, 196) * 1.04, C(122, 128, 162), C(255, 214, 160) * .7
    for n, x, h in (('halberdier', 385, 560), ('pikeman', 30, 480), ('spearman-2', 1050, 420)): put(L, 'humans/' + n, x, 905, h, li * .95, am, .5 if x < 800 else -.5, 'blue', x > 800, rim=rim * .7)
    put(L, K, 225, 960, 700, li, am, .6, 'blue', rim=rim); put(L, 'illyos', 1440, 960, 740, li, am, -.6, flip=True, rim=rim)


def grade(c, n, seed):
    """One old print look for figures and land: a little paper grain, warm blacks."""
    g = np.random.default_rng(seed).normal(0, 1, (H // 2, W // 2)).astype('f4'); g = np.asarray(Image.fromarray(g).resize((W, H), Image.BICUBIC)); c = np.clip(c, 0, 1.2); c = np.where(c > .82, .82 + .18 * np.tanh((c - .82) / .18), c)
    return np.clip(c * .975 + C(14, 11, 12) + (g * n)[..., None], 0, 1)


if __name__ == '__main__':
    for k in map(int, ARG[3:]):
        B, F, A = layers(k); A = A.copy(); F = F.copy(); globals()['p%d' % k]([F, A]); B, F = grade(B, .006, k), grade(F, .005, 50 + k)
        A = np.clip(A, 0, 1); f2i(B * (1 - A[..., None]) + F * A[..., None]).resize((1600, 900), Image.LANCZOS).save('%s/c%d.jpg' % (WORK, k), quality=90)
        if not TEST:
            b = f2i(B); b.save('%s/p%d_back.webp' % (WORK, k), quality=84, method=6); f = f2i(F); f.putalpha(f2i(A)); f.save('%s/p%d_front.webp' % (WORK, k), quality=86, method=6); print(k, *[os.path.getsize('%s/p%d_%s.webp' % (WORK, k, q)) // 1024 for q in ('back', 'front')])
