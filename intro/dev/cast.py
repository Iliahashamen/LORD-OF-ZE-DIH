"""Puts the painted figures (Battle for Wesnoth portraits, GPL-2.0-or-later) into the landscapes of scenes.py and writes the game's layers at 2560x1440.
Run: cast.py <work dir> <.../data/core/images/portraits> <weights dir> <picture...> [--test]. Pictures: see SCENES. The things in their hands come from props.py <work dir>."""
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
    z = np.load('%s/s%s.npz' % (WORK, k)); B, F, A = (z[i].astype('f4') for i in 'BFA'); c = np.clip(B * (1 - A[..., None]) + F * A[..., None], 0, 1)
    a = np.asarray(Image.fromarray(A).resize((W, H), Image.BICUBIC)); a = ss(.12, .88, a)
    return keep('b%s' % k, lambda: big(np.clip(B, 0, 1))), keep('f%s' % k, lambda: big(c)), a


def blue(c):
    """Red cloth becomes the blue of the humans."""
    q = np.asarray(f2i(c).convert('HSV')).astype('f4'); red = np.minimum(q[..., 0], 255 - q[..., 0]); m = (np.clip((13 - red) / 5, 0, 1) * np.clip((q[..., 1] - 120) / 40, 0, 1))[..., None]
    b = q.copy(); b[..., 0] = 152; b[..., 1] *= .72; return c * (1 - m) + i2f(Image.fromarray(b.astype('u1'), 'HSV').convert('RGB')) * m


def figure(name, tint=None):
    """4x portrait as premultiplied RGBA."""
    def make():
        if name.startswith('prop_'): q = i2f(Image.open('%s/%s.png' % (WORK, name))); return np.dstack([q[..., :3] * q[..., 3:], q[..., 3]]).astype('f2')
        p = HERE + '/../../tools/src/illyos_big.png' if name == 'illyos' else POR + '/' + name + '.png'; q = i2f(Image.open(p).convert('RGBA')); a = q[..., 3]; c = q[..., :3].copy()
        k = np.maximum(a, 1e-3); cc, kk = [gb(c[..., i] * a, 2.5) for i in range(3)], gb(a, 2.5); fill = np.dstack(cc) / np.maximum(kk, 1e-3)[..., None]; c = np.where(a[..., None] > .9, c, fill)
        if tint == 'blue': c = blue(c)
        if tint == 'rust': l = c.mean(2, keepdims=True); c = (l + (c - l) * .5) * C(255, 222, 196) * .95
        if tint == 'alien': l = c.mean(2, keepdims=True); c = np.clip(np.dstack([c[..., 0] * .62 + c[..., 2] * .25, c[..., 1] * .92, c[..., 2] * .7 + c[..., 1] * .45]), 0, 1)
        if tint == 'green': l = c.mean(2, keepdims=True); k = ((c[..., 0] - c[..., 2]) > .10)[..., None]; c = np.where(k, l * C(178, 226, 120) * 1.12 * .7 + c * .3, c)
        if tint == 'bones': l = c.mean(2, keepdims=True); k = gb(((np.ptp(c, axis=2) < .09) & (l[..., 0] < .42)), 1.2)[..., None]; c = c * (1 - k) + np.clip(l * C(255, 176, 104) * 1.5, 0, 1) * k
        r = sr.up(np.clip(c, 0, 1), SMALL); al = np.asarray(Image.fromarray(a).resize((r.shape[1], r.shape[0]), Image.BICUBIC)); al = ss(.15, .85, al); return np.dstack([r * al[..., None], al]).astype('f2')
    return keep('p_%s_%s' % (name.replace('/', '_'), tint), make)


def put(L, name, x, bottom, h, li, am, side=0., tint=None, flip=False, rot=0., rim=None, hz=None, glow=None, dark=0., sat=.92, fade=0.):
    """x: middle, bottom: lower edge, h: height of the whole picture, all in panel units (1600 x 900). li / am: light and shadow colour, side: -1 light from the left."""
    F, A = L; q = figure(name, tint); s = h * Z / q.shape[0]; sz = (max(2, int(q.shape[1] * s)), int(h * Z)); q = np.dstack([np.asarray(Image.fromarray(q[..., i]).resize(sz, Image.LANCZOS)) for i in range(4)])
    if glow: q = visor(q, glow, s)
    if fade: n = gb(np.random.default_rng(7).normal(0, 1, q.shape[:2]), 5) * 5; q = q * ss(0, fade, 1 - np.linspace(0, 1, q.shape[0])[:, None] + n * fade * .35 - .01)[..., None]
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


K = 'dwarves/lord'
def table(L, top, li):
    """The party table in front of everybody."""
    F, A = L; yy, xx = np.mgrid[0:H, 0:W].astype('f4'); n = np.random.default_rng(3).normal(0, 1, (H // 4, 40)).astype('f4'); n = np.asarray(Image.fromarray(gb(n, 1)).resize((W, H), Image.BICUBIC)); y = yy / Z - top; m = ss(0, 1.6, y)
    c = np.where((y < 44)[..., None], C(150, 98, 56) * (.86 + n * .5)[..., None] * (1.12 - y / 150)[..., None], C(84, 50, 30) * (.8 + n * .5)[..., None] * np.clip(1 - (y - 44) / 190, .35, 1)[..., None]); c = c * np.where(np.abs(y - 45) < 1.5, 1.5, 1)[..., None] * li
    F[:] = F * (1 - m[..., None]) + c * m[..., None]; A[:] = np.maximum(A, m)
def prop(L, name, x, bottom, h, li, am, side=-.5, rot=0., glow=None, flip=False):
    """glow: (colour, radius, strength) around it."""
    if glow:
        F, A = L; yy, xx = np.mgrid[0:H, 0:W].astype('f4'); g = np.exp(-(((xx - x * Z) ** 2 + (yy - (bottom - h * .55) * Z) ** 2) / (glow[1] * Z) ** 2)) * glow[2]; an = np.maximum(A, g * .8); F[:] = np.where(A[..., None] > .02, F * A[..., None] / np.maximum(an, 1e-3)[..., None], glow[0]) + g[..., None] * glow[0] * .5; A[:] = an
    put(L, 'prop_' + name, x, bottom, h, li, am, side, None, flip, rot, sat=1.)
def pole(L, x, y0, y1):
    F, A = L; yy, xx = np.mgrid[0:H, 0:W].astype('f4'); u = xx / Z - x - (yy / Z - y0) * .03; a = ss(5.2, 4.2, np.abs(u)) * (yy / Z > y0) * (yy / Z < y1); c = C(150, 110, 74) * np.clip(.95 - u * .11, .3, 1.3)[..., None]; F[:] = F * (1 - a[..., None]) + c * a[..., None]; A[:] = np.maximum(A, a)
def hair(L, x, y, r, rot):
    """What is left of the blond hair of ILLYOS."""
    F, A = L; im = Image.new('RGBA', (W, H)); d = ImageDraw.Draw(im); g = np.random.default_rng(5); cols = [(240, 206, 110), (214, 170, 74), (172, 126, 48), (250, 224, 146)]
    for i in range(150):
        t = np.radians(g.uniform(-200, 22) + rot); u = np.array([np.cos(t), np.sin(t)]); p = np.array([x, y]) + u * r * np.array([1, 1.02]); q = p + u * r * g.uniform(.05, .22) + np.array([0, r * .25]); e = p + u * r * .22 + np.array([g.uniform(-.2, .2) * r, r * g.uniform(.5, 1.25) * (.25 + abs(u[0]))]); c = cols[i % 4]
        pts = [tuple(((1 - s) ** 2 * p + 2 * s * (1 - s) * q + s * s * e) * Z) for s in np.linspace(0, 1, 9)]
        for k in range(8): d.line([pts[k], pts[k + 1]], fill=c + (255,), width=max(1, int((1 - k / 9) * r * .07 * Z)))
    q = i2f(im); a = q[..., 3:]; F[:] = F * (1 - a) + q[..., :3] * a * .95; A[:] = np.maximum(A, a[..., 0])
def party(L):
    li, am, rim = C(255, 240, 214) * 1.08, C(150, 158, 182), C(255, 226, 170) * .5
    put(L, 'humans/thief+female', 135, 800, 560, li, am, .6, rim=rim); put(L, 'humans/general', 1490, 800, 560, li, am, .6, 'blue', True, rim=rim)
    put(L, 'humans/mage-red+female', 335, 800, 540, li, am, .6, rim=rim); put(L, 'humans/master-at-arms', 560, 800, 540, li, am, .6, 'blue', flip=True, rim=rim)
    put(L, 'elves/sorceress', 1300, 800, 560, li, am, .6, flip=True, rim=rim); put(L, K, 1040, 850, 690, li, am, .7, 'blue', rim=rim); put(L, 'elves/lady', 785, 800, 580, li, am, .6, rim=rim)
    table(L, 690, 1.); [prop(L, 'mug', x, y, h, li, am, rot=q, flip=f) for x, y, h, q, f in ((210, 742, 120, 0, 0), (455, 748, 136, 0, 1), (690, 738, 116, 0, 0), (905, 750, 140, 0, 1), (1190, 744, 128, 0, 0), (1385, 738, 114, 0, 1))]; prop(L, 'pack', 1510, 752, 190, li, am)
def saucer(L):
    li, am, rim = C(150, 190, 236) * .74, C(56, 72, 124), C(110, 255, 196) * .9
    put(L, 'elves/lady', 1400, 905, 600, li, am, -.7, flip=True, rim=rim, sat=.7); put(L, 'humans/master-at-arms', 790, 940, 560, li, am, -.6, 'blue', rim=rim, sat=.7); put(L, K, 1060, 925, 740, li * 1.1, am * 1.1, -.7, 'blue', flip=True, rim=rim, sat=.75)
def storm(L):
    li, am, rim = C(255, 206, 160) * 1.02, C(120, 104, 124), C(255, 150, 80) * .9; hz = (C(150, 80, 54), .28)
    for n, x, h, fl in (('grunt-4', 470, 420, 0), ('crossbowman', 90, 440, 0), ('grunt-3', 700, 420, 0), ('slurbow', 930, 430, 1), ('grunt-6', 1150, 420, 1), ('archer', 1400, 440, 1)): put(L, 'orcs/' + n, x, 760, h, li, am, .3, None, fl, rim=rim, hz=hz)
    for n, x, h, fl in (('warrior', 430, 540, 0), ('sovereign', 175, 690, 0), ('slayer', 1470, 600, 1), ('grunt', 1020, 520, 0), ('ruler', 1250, 640, 1), ('ruler-2', 740, 660, 0)): put(L, 'orcs/' + n, x, 905, h, li, am, .3, None, fl, rim=rim)
def thrown(L):
    li, am, rim = C(255, 176, 120) * .98, C(92, 86, 116), C(255, 130, 50) * 1.
    put(L, 'orcs/grunt-5', 100, 905, 560, li, am, -.5, rim=rim); put(L, 'orcs/grunt-2', 290, 905, 620, li, am, -.5, rim=rim); put(L, 'orcs/ruler', 1445, 920, 680, li, am, -.7, flip=True, rim=rim)
    put(L, 'undead/ghoul', 1035, 900, 800, li * 1.06, am * 1.15, -.5, rim=rim, sat=.9); put(L, K, 560, 985, 560, li * 1.05, am * 1.1, .2, 'blue', rot=52, rim=rim)
def flight(L):
    li, am, rim = C(244, 244, 250), C(120, 138, 176), C(255, 250, 236) * .5
    pole(L, 690, 385, 905); prop(L, 'socks', 690, 560, 190, li, am, rot=-4)
    for i, (x, y, h) in enumerate(((1550, 910, 470), (1420, 910, 475), (1290, 910, 470), (1170, 910, 480), (1040, 910, 475), (920, 910, 480), (1500, 930, 400), (1350, 930, 405), (1210, 930, 410), (1070, 930, 405), (930, 930, 410), (790, 930, 420))): put(L, 'humans/' + MEN[i], x, y, h, li * (.86 if i < 6 else .96), am, -.6, 'blue', i % 3 == 1, rim=rim, hz=(C(176, 190, 212), .2) if i < 6 else None)
    put(L, K, 380, 990, 760, li, am, -.6, 'blue', rim=rim); prop(L, 'pack', 640, 775, 190, li, am)
MEN = ['spearman', 'swordsman-2', 'pikeman', 'swordsman', 'spearman-2', 'bowman', 'swordsman-3', 'sergeant', 'javelineer', 'lieutenant', 'royal-guard', 'halberdier']
def cave(L):
    F, A = L; li, am, rim = C(255, 196, 132) * 1.04, C(64, 66, 98), C(255, 160, 80) * .8
    for i, (x, y, h) in enumerate(((560, 830, 440), (1045, 905, 540), (370, 780, 430), (1235, 780, 430), (180, 800, 450), (1420, 800, 450))): put(L, 'humans/' + MEN[i], x, y, h, li * .74, am, 1 if x < 800 else -1, 'blue', (x < 800) == (i in (2, 3)), rim=rim * .5, dark=.3)
    for i, (x, y, h) in enumerate(((530, 905, 470), (1080, 905, 470), (300, 915, 520), (1310, 915, 520), (85, 925, 560), (1520, 925, 560))): put(L, 'humans/' + MEN[i + 6], x, y, h, li * .95, am, 1 if x < 800 else -1, 'blue', i in (1, 3, 5), rim=rim, dark=.35)
    put(L, K, 830, 905, 640, li * 1.08, am * 1.2, 0, 'blue', rim=rim, dark=.2); fire(L, 800, 905, 215, .34)
def snowmen(L, x, y, li, am, rim, side, w=1.):
    for i, (n, dx, h) in enumerate((('spearman', -215, 430), ('pikeman', 215, 440), ('swordsman-2', -125, 440), ('spearman-2', 130, 430))): put(L, 'humans/' + n, x + dx * w, y, h, li * .92, am, side, 'blue', rim=rim * .7)
def bones(L):
    li, am, rim = C(255, 240, 222) * 1.03, C(126, 136, 168), C(255, 236, 206) * .5
    snowmen(L, 1360, 915, li, am, rim, -.5); put(L, K, 1340, 950, 610, li, am, -.5, 'blue', flip=True, rim=rim); put(L, 'undead/skeleton', 470, 990, 760, li * 1.1, am * 1.1, -.5, 'bones', rot=14, rim=rim, sat=.95, fade=.1)
    hair(L, *HEAD); prop(L, 'map', 500, 760, 235, li, am, rot=-9); prop(L, 'potion', 900, 745, 250, li, am, glow=(C(255, 196, 70), 190, .6))
HEAD = (474, 338, 54, 14)
def rizhon(L):
    li, am, rim = C(255, 228, 196) * 1.04, C(122, 128, 162), C(255, 214, 160) * .7
    for n, x, h in (('pikeman', 30, 480), ('spearman-2', 1290, 430), ('swordsman-2', 1430, 500), ('royal-guard', 1560, 560)): put(L, 'humans/' + n, x, 905, h, li * .95, am, .5 if x < 800 else -.5, 'blue', x > 800, rim=rim * .7)
    put(L, K, 225, 960, 700, li, am, .6, 'blue', rim=rim); prop(L, 'potion', 530, 740, 215, li, am, glow=(C(255, 196, 70), 170, .6))
def last_words(L):
    li, am, rim = C(255, 186, 134) * 1.02, C(98, 90, 122), C(255, 140, 60)
    for n, x, h, fl in (('halberdier', 150, 520, 0), ('swordsman-2', 740, 440, 0), ('pikeman', 1500, 480, 1)): put(L, 'humans/' + n, x, 880, h, li * .8, am, .3, 'blue', fl, rim=rim * .6, hz=(C(140, 84, 70), .16))
    put(L, 'undead/ghoul', 1130, 1070, 820, li * 1.04, am * 1.1, -.5, rot=-24, rim=rim, sat=.9); put(L, K, 440, 945, 730, li, am, .5, 'blue', rim=rim)
def knight(L):
    li, am, rim = C(244, 244, 250), C(120, 138, 176), C(255, 250, 236) * .5
    prop(L, 'catapult', 1200, 775, 510, li, am); put(L, 'humans/marshal', 890, 930, 500, li, am, -.5, 'blue', rot=62, rim=rim, fade=.28); put(L, K, 300, 960, 720, li, am, -.5, 'blue', rim=rim); prop(L, 'plan', 640, 700, 250, li, am, rot=-7)
def wand(L):
    li, am, rim = C(255, 232, 196) * 1.02, C(120, 128, 140), C(255, 220, 160) * .6
    put(L, 'goblins/rouser', 1490, 890, 430, li * .9, am, -.5, flip=True, rim=rim); put(L, 'orcs/warlord', 1080, 1060, 720, li * 1.55, am * 1.5, -.5, 'green', flip=True, rot=-32, rim=rim, fade=.15); put(L, K, 420, 950, 720, li, am, .5, 'blue', rim=rim); prop(L, 'wand', 745, 735, 560, li, am, rot=-16, glow=(C(90, 255, 170), 230, .42))
def elves(L):
    li, am, rim = C(196, 232, 214) * .92, C(74, 104, 108), C(150, 255, 200) * .7
    for n, x, h, fl in (('archer', 120, 400, 0), ('marksman', 420, 390, 0), ('ranger', 1210, 390, 1), ('hero', 1490, 400, 1)): put(L, 'elves/' + n, x, 770, h, li * .8, am, 0, None, fl, rim=rim * .5, hz=(C(70, 104, 100), .42))
    for n, x, h, fl in (('captain', 300, 600, 0), ('sorceress', 1310, 600, 1), ('archer+female', 560, 540, 0), ('lady', 1070, 560, 1)): put(L, 'elves/' + n, x, 905, h, li, am, .2, None, fl, rim=rim, hz=(C(60, 90, 90), .12))
    put(L, 'elves/high-lord', 815, 920, 740, li * 1.08, am, .2, rim=rim)
SCENES = {'intro_1': (1, party), 'intro_2': ('night', saucer), 'intro_3': ('landing', storm), 'intro_4': (3, thrown), 'intro_5': (4, flight), 'intro_6': (5, cave), 'intro_7': (6, bones), 'intro_8': (7, rizhon), 'rizhon_1': ('fallen', last_words), 'rizhon_2': (4, knight), 'amsterdam_1': ('goblin', wand), 'amsterdam_2': ('wood', elves)}


def grade(c, n, seed):
    """One old print look for figures and land: a little paper grain, warm blacks."""
    g = np.random.default_rng(seed).normal(0, 1, (H // 2, W // 2)).astype('f4'); g = np.asarray(Image.fromarray(g).resize((W, H), Image.BICUBIC)); c = np.clip(c, 0, 1.2); c = np.where(c > .82, .82 + .18 * np.tanh((c - .82) / .18), c)
    return np.clip(c * .975 + C(14, 11, 12) + (g * n)[..., None], 0, 1)


if __name__ == '__main__':
    for k in ARG[3:]:
        land, fn = SCENES[k]; B, F, A = layers(land); A = A.copy(); F = F.copy(); A *= land != 'goblin'; fn([F, A]); n = list(SCENES).index(k); B, F = grade(B, .006, n), grade(F, .005, 50 + n)
        A = np.clip(A, 0, 1); f2i(B * (1 - A[..., None]) + F * A[..., None]).resize((1600, 900), Image.LANCZOS).save('%s/c_%s.jpg' % (WORK, k), quality=90)
        if not TEST:
            b = f2i(B); b.save('%s/%s_back.webp' % (WORK, k), quality=84, method=6); f = f2i(F); f.putalpha(f2i(A)); f.save('%s/%s_front.webp' % (WORK, k), quality=86, method=6); print(k, *[os.path.getsize('%s/%s_%s.webp' % (WORK, k, q)) // 1024 for q in ('back', 'front')])
