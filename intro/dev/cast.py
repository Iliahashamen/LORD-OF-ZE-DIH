"""Puts the painted figures (Battle for Wesnoth portraits, GPL-2.0-or-later) into the landscapes of scenes.py and writes the game's pictures at 2048x1152.
Run: cast.py <work dir> <.../data/core/images/portraits> <weights dir> <picture...> [--test]. Pictures: see SCENES. The things in their hands come from props.py <work dir> and paint_ai.py (ai_*.png)."""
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


GREY = np.array((92, 97, 107), 'f4') / 255
# where paint_flux.py painted a new face: the part of the 4x portrait, and the outline of the face in it (of 768)
FACE = {'dwarves/lord': ((250, 130, 950, 830), [(278, 290), (300, 268), (395, 262), (412, 330), (424, 352), (437, 330), (437, 268), (500, 272), (522, 300), (520, 470), (512, 585), (440, 600), (310, 600), (268, 585), (288, 470), (296, 380)]),
    'humans/swordsman-2': ((450, 20, 1310, 880), [(315, 175), (430, 165), (512, 190), (525, 318), (512, 430), (452, 495), (378, 475), (318, 320)]), 'humans/bowman': ((500, 60, 1200, 760), [(281, 238), (384, 217), (494, 232), (499, 371), (458, 505), (396, 527), (313, 476), (279, 345)]), 'humans/sergeant': ((420, 40, 1120, 740), [(288, 400), (481, 365), (504, 541), (457, 667), (370, 675), (299, 588)]), 'undead/ghoul': ((300, 0, 1300, 1000), [(0, 0), (768, 0), (768, 768), (0, 768)])}
HANDS = {'dwarves/lord': [[(685, 940), (762, 858), (830, 850), (934, 903), (934, 1014), (900, 1052), (770, 1077), (748, 1000)]]}      # DYSON's bare hands, in pixels of the big picture
_P = {'beer': [[(443, 482), (505, 478), (524, 540), (505, 590), (462, 580), (438, 545)], [(593, 335), (625, 328), (625, 388), (598, 368)], [(762, 335), (800, 333), (824, 365), (824, 400), (814, 453), (770, 448), (756, 380)]],
      'drink': [[(258, 141), (260, 116), (348, 116), (348, 146)], [(226, 133), (250, 126), (229, 185), (226, 205), (240, 230), (275, 251), (318, 252), (325, 235), (347, 226), (350, 252), (330, 267), (290, 277), (262, 285), (250, 266), (214, 241), (221, 180)], [(560, 860), (612, 830), (658, 845), (658, 896), (560, 896)]],
      'look': [[(648, 438), (653, 380), (678, 335), (702, 342), (694, 368), (735, 358), (775, 343), (782, 360), (768, 395), (771, 420), (742, 448), (698, 473), (680, 440)], [(400, 470), (497, 500), (482, 540), (467, 592), (425, 540)]],
      'fall': [[(113, 80), (143, 38), (200, 38), (263, 80), (232, 145), (182, 174), (113, 142)], [(593, 195), (670, 189), (706, 232), (702, 270), (640, 264), (598, 232)]],
      'wand': [[(376, 482), (430, 470), (514, 518), (514, 562), (460, 604), (433, 572), (384, 548)], [(576, 500), (600, 456), (640, 466), (684, 488), (686, 592), (600, 600)]],
      'torch': [[(106, 375), (140, 333), (190, 330), (224, 330), (224, 360), (207, 400), (192, 442), (120, 457), (110, 415)], [(700, 288), (760, 280), (808, 350), (802, 387), (772, 410), (703, 392), (700, 345)]],
      'point': [[(720, 237), (760, 213), (790, 193), (876, 166), (880, 184), (817, 212), (823, 265), (814, 288), (790, 288), (765, 272), (745, 281)], [(168, 738), (172, 712), (184, 690), (188, 658), (225, 646), (270, 653), (281, 690), (277, 737), (225, 745)]]}
HANDS.update({'prop_p_' + k: [[(x * 4, y * 4) for x, y in q] for q in v] for k, v in _P.items()})
def skin(c, name):
    """DYSON's hands as light as his face: only warm brown pixels inside the outlines, by their brightness."""
    if name not in HANDS: return c
    m = Image.new('L', (c.shape[1], c.shape[0])); [ImageDraw.Draw(m).polygon(p, fill=255) for p in HANDS[name]]; m = i2f(m.filter(ImageFilter.GaussianBlur(2))); l = c[..., :3].max(-1); w = gb(ss(0, .05, c[..., 0] - c[..., 2]), 1.2) * (1 - ('prop' in name) * ss(.62, .72, c[..., 1] / np.maximum(l, .02)) * ss(.62, .78, (c[..., 0] - c[..., 2]) / np.maximum(l, .02))) * m; x = np.clip(l * SKIN.get(name, 1.), 0, 1)
    f = np.dstack([np.interp(x, [0, .10, .22, .42, .62, 1], v) for v in ([0, .16, .58, .90, .98, 1], [0, .09, .36, .68, .82, .92], [0, .07, .27, .56, .72, .86])]); return np.dstack([c[..., :3] * (1 - w[..., None]) + f * w[..., None], c[..., 3:]]) if c.shape[2] == 4 else c * (1 - w[..., None]) + f * w[..., None]
SKIN = {'dwarves/lord': 1.5, 'prop_p_fall': 1.7, 'prop_p_beer': 1.7, 'prop_p_point': 1.4, 'prop_p_wand': 1.3, 'prop_p_torch': 1.5, 'prop_p_drink': 1.4, 'prop_p_look': 1.2}
HOLES = {'prop_p_yeev': [(.483, .5)], 'prop_p_horse3': [(.33, .8), (.35, .84)]}      # background seen through an arm
def figure(name, tint=None):
    """4x portrait as premultiplied RGBA. name@face: the same figure with a face painted by paint_flux.py (fx_*.png). prop_x: a thing, painted on GREY too if ai_x.png is there."""
    if '@' in name:
        n, face = name.split('@'); q = figure(n, tint); p = Image.open('%s/fx_%s_%s.png' % (WORK, n.split('/')[-1], face)).convert('RGB'); x0, y0, x1, y1 = FACE[n][0]; f = Image.new('RGB', (q.shape[1], q.shape[0])); f.paste(p.resize((x1 - x0, y1 - y0), Image.LANCZOS), (x0, y0))
        m = Image.new('L', f.size); ImageDraw.Draw(m).polygon([(x0 + x / 768 * (x1 - x0), y0 + y / 768 * (y1 - y0)) for x, y in FACE[n][1]], fill=255); m = i2f(m.filter(ImageFilter.GaussianBlur(7)))[..., None]; a = np.clip(q[..., 3:], 0, 1); return np.dstack([q[..., :3] * (1 - m) + i2f(f) * a * m, a])
    def painted():
        im = Image.open('%s/ai_%s.png' % (WORK, name[5:])).convert('RGB'); c = np.clip(sr.up(i2f(im), SMALL), 0, 1); c = skin(c, name); im = f2i(c); e = np.concatenate([c[:8].reshape(-1, 3), c[-8:].reshape(-1, 3), c[:, :8].reshape(-1, 3), c[:, -8:].reshape(-1, 3)]); g = np.median(e, 0)
        far = np.abs(c - g).max(-1); near = Image.fromarray(((far < .075) * 255).astype('u1')).convert('L'); near = near.copy()
        for x, y in [(1, 1), (im.width - 2, 1), (1, im.height - 2), (im.width - 2, im.height - 2), (im.width // 2, 1), (im.width // 2, im.height - 2), (1, im.height // 2), (im.width - 2, im.height // 2)] + [(int(x * im.width), int(y * im.height)) for x, y in HOLES.get(name, [])]:
            if near.getpixel((x, y)) == 255: ImageDraw.floodfill(near, (x, y), 128)
        a = gb((np.asarray(near) != 128).astype('f4'), 1.6); a = ss(.45, .95, a); ys, xs = np.nonzero(a > .5); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1; c = np.clip((c - g * (1 - a[..., None])), 0, 1); return np.dstack([c, a])[y0:y1, x0:x1].astype('f2')
    if name.startswith('prop_') and os.path.exists('%s/ai_%s.png' % (WORK, name[5:])): return keep('pa_' + name, painted)
    def make():
        if name.startswith('prop_'): q = i2f(Image.open('%s/%s.png' % (WORK, name))); return np.dstack([q[..., :3] * q[..., 3:], q[..., 3]]).astype('f2')
        p = HERE + '/../../tools/src/illyos_big.png' if name == 'illyos' else POR + '/' + name + '.png'; q = i2f(Image.open(p).convert('RGBA')); a = q[..., 3]; c = q[..., :3].copy()
        k = np.maximum(a, 1e-3); cc, kk = [gb(c[..., i] * a, 2.5) for i in range(3)], gb(a, 2.5); fill = np.dstack(cc) / np.maximum(kk, 1e-3)[..., None]; c = np.where(a[..., None] > .9, c, fill)
        if tint == 'blue': c = blue(c)
        if tint == 'rust': l = c.mean(2, keepdims=True); c = (l + (c - l) * .5) * C(255, 222, 196) * .95
        if tint == 'alien': l = c.mean(2, keepdims=True); c = np.clip(np.dstack([c[..., 0] * .62 + c[..., 2] * .25, c[..., 1] * .92, c[..., 2] * .7 + c[..., 1] * .45]), 0, 1)
        if tint == 'green': l = c.mean(2, keepdims=True); k = ((c[..., 0] - c[..., 2]) > .10)[..., None]; c = np.where(k, l * C(178, 226, 120) * 1.12 * .7 + c * .3, c)
        if tint == 'bones': l = c.mean(2, keepdims=True); k = gb(((np.ptp(c, axis=2) < .09) & (l[..., 0] < .42)), 1.2)[..., None]; c = c * (1 - k) + np.clip(l * C(255, 176, 104) * 1.5, 0, 1) * k
        r = sr.up(np.clip(c, 0, 1), SMALL); al = np.asarray(Image.fromarray(a).resize((r.shape[1], r.shape[0]), Image.BICUBIC)); al = ss(.15, .85, al); return np.dstack([skin(r, name) * al[..., None], al]).astype('f2')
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


K = 'dwarves/lord'      # DYSON; his faces: laugh, shock, sad, angry, shout, smug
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
def view(land, x=800, y=450, z=1., blur=0., dark=1., tone=None):
    """A landscape as one picture, or a part of it (middle x, y, enlarged z times), soft behind a close-up."""
    if land.endswith('.png'): c = keep('v_' + land[:-4], lambda: big(i2f(Image.open('%s/%s' % (WORK, land)).convert('RGB')).astype('f4')))
    else: B, F, A = layers(land); c = B * (1 - A[..., None]) + F * A[..., None]
    if z != 1: w, h = W / z, H / z; x0, y0 = np.clip(x * Z - w / 2, 0, W - w), np.clip(y * Z - h / 2, 0, H - h); c = i2f(f2i(c).resize((W, H), Image.LANCZOS, (x0, y0, x0 + w, y0 + h)))
    if blur: c = np.dstack([gb(c[..., i], blur * Z) for i in range(3)])
    c = c * dark; c = c if tone is None else c * tone
    return [c.astype('f4'), np.ones((H, W), 'f4')]
def light(L, x, y, r, col, k):
    """A soft shine over everything."""
    yy, xx = np.mgrid[0:H, 0:W].astype('f4'); L[0][:] = L[0] + (np.exp(-(((xx - x * Z) ** 2 + (yy - y * Z) ** 2) / (r * Z) ** 2)) * k)[..., None] * col * (1.15 - L[0])
def sparks(L, x, y, w, h, n, col=C(255, 206, 96), seed=3):
    g = np.random.default_rng(seed); im = Image.new('L', (W, H)); d = ImageDraw.Draw(im)
    for _ in range(n): px, py, r = (x + g.normal(0, w)) * Z, (y - abs(g.normal(0, h))) * Z, g.uniform(.8, 3.4) * Z * .7; d.ellipse([px - r, py - r, px + r, py + r], fill=int(g.uniform(130, 255)))
    a = i2f(im); L[0][:] = L[0] + (a[..., None] + gb(a, 7 * Z)[..., None] * 1.6) * col
SUN = C(255, 240, 214) * 1.08, C(150, 158, 182), C(255, 226, 170) * .5
SNOW = C(244, 244, 250), C(120, 138, 176), C(255, 250, 236) * .5
FIRE = C(255, 190, 136) * 1.02, C(96, 88, 116), C(255, 130, 50)
NIGHT = C(170, 190, 226) * .8, C(66, 78, 120), C(120, 255, 200) * .9
CAMP = C(255, 196, 132) * 1.04, C(70, 70, 100), C(255, 160, 80) * .8
def plain(t):
    """DYSON's skin stays light in every light: fire, forest and night colour him only a little."""
    f = lambda c, k: c * (1 - k) + np.full(3, c.max() * .96, 'f4') * k; return f(t[0], .72), f(t[1], .6) * 1.12, t[2] * .8
def who(L, name, x, bottom, h, t, side=.5, flip=False, tint='blue', rot=0., k=1., **o): t = plain(t) if name.startswith(K) else t; put(L, name, x, bottom, h, t[0] * k, t[1] * k, side, tint, flip, rot, rim=t[2] * o.pop('r', 1.), **o)
def thing(L, name, x, bottom, h, t, rot=0., glow=None, flip=False): prop(L, name, x, bottom, h, t[0], t[1], -.5, rot, glow, flip)


def pose(L, name, x, bottom, h, t, side=.5, flip=False, rot=0., k=1.): t = plain(t) if name in _P else t; put(L, 'prop_p_' + name, x, bottom, h, t[0] * k, t[1] * k, side, None, flip, rot, rim=t[2], sat=.96)
HIDE = 20      # busts end below the picture


def i01():
    L = view('1'); who(L, K + '@proud', 1000, 1010, 900, SUN, .7); return L
def i02():
    L = view('1'); who(L, 'elves/sorceress', 1340, 800, 600, SUN, .6, True, None); who(L, 'elves/lady', 270, 800, 620, SUN, .6, False, None); pose(L, 'beer', 760, 930, 800, SUN, .7)
    table(L, 700, 1.); [thing(L, 'mug', x, y, h, SUN, 0, None, f) for x, y, h, f in ((470, 790, 150, 1), (1100, 790, 150, 0), (120, 780, 140, 0))]; thing(L, 'pack', 1420, 800, 210, SUN); return L
def i03():
    L = view('room.png'); streak(L, 1120, 235, 420, -9); pose(L, 'look', 330, 930, 850, (C(226, 226, 238), C(118, 120, 152), NIGHT[2] * .6), .7); light(L, 1120, 240, 420, C(110, 255, 190), .18); return L
def streak(L, x, y, w, rot):
    """The saucer, so fast that it leaves a trail; only inside the window."""
    m = np.asarray(Image.open(WORK + '/room_hole.png').resize((W, H), Image.BICUBIC)).astype('f4')[..., None] / 255; T = [np.zeros((H, W, 3), 'f4'), np.zeros((H, W), 'f4')]; q = figure('prop_saucer'); s = w * Z / q.shape[1]; h = q.shape[0] * s / Z
    yy, xx = np.mgrid[0:H, 0:W].astype('f4'); a = np.radians(-rot); u = ((xx / Z - x) * np.cos(a) + (yy / Z - y) * np.sin(a)); v = (-(xx / Z - x) * np.sin(a) + (yy / Z - y) * np.cos(a)); n = np.asarray(Image.fromarray(np.random.default_rng(4).random((60, 1)).astype('f4')).resize((1, 600), Image.BICUBIC))[:, 0]
    tr = ss(0, 60, u) * np.exp(-np.maximum(u, 0) / 330) * ss(h * .46, h * .05, np.abs(v)) * (.45 + .9 * n[np.clip((v / h + .5) * 599, 0, 599).astype(int)]); c = L[0] + tr[..., None] * C(140, 255, 210) * 1.5 * (1.1 - L[0])
    put(T, 'prop_saucer', x, y + h * .62, h, C(240, 250, 250), C(150, 190, 190), 0, None, rot=rot, sat=1.); al = T[1][..., None]; c = c * (1 - al) + T[0] * al; L[0][:] = L[0] * (1 - m) + c * m
def i04():
    L = view('landing'); [who(L, 'orcs/' + n, x, 760, h, FIRE, .3, f, None, hz=(C(150, 80, 54), .28)) for n, x, h, f in (('grunt-3', 640, 430, 0), ('grunt-6', 1060, 430, 1))]
    who(L, 'orcs/warrior', 380, 920, 640, FIRE, .3, False, None, k=.95); who(L, 'orcs/slayer', 1290, 920, 680, FIRE, .3, True, None, k=.95); who(L, 'orcs/sovereign', 830, 960, 840, FIRE, .3, False, None); return L
def i05():
    L = view('3'); who(L, 'orcs/ruler', 1400, 940, 760, FIRE, -.5, True, None, k=.9); who(L, 'orcs/grunt-2', 160, 920, 640, FIRE, .5, False, None, k=.9); who(L, K + '@shock', 800, 1180, 1120, FIRE, -.5, k=1.05); return L
def i06():
    L = view('3'); who(L, 'undead/ghoul', 1230, 960, 860, FIRE, -.5, True, None); pose(L, 'fall', 500, 850, 740, FIRE, .3, k=1.05); return L
def i07():
    L = view('4'); [who(L, 'humans/' + n, x, y, h, SNOW, -.5, k=.95, r=.6, flip=f) for n, x, y, h, f in (('pikeman', 1500, 890, 500, 0), ('spearman', 1340, 890, 510, 0), ('swordsman-2@worry', 1130, 920, 620, 0), ('bowman@sad', 850, 940, 660, 0))]; who(L, K + '@angry', 420, 1010, 860, SNOW, -.5); return L
def i08():
    L = view('4'); pose(L, 'socks', 900, 930, 850, SNOW, -.5); thing(L, 'pack', 470, 880, 260, SNOW); thing(L, 'mug', 250, 885, 200, SNOW, 0, None, True); return L
def i09():
    L = view('5'); who(L, 'humans/bowman@sad', 300, 1010, 820, CAMP, 1); who(L, 'humans/sergeant', 1310, 1010, 820, CAMP, -1, True, k=.9); who(L, K + '@sad', 830, 960, 680, CAMP, 0, k=.95); fire(L, 800, 905, 190, .34); return L
def i10():
    L = view('5', 800, 480, 1.25, .8, .9); who(L, K + '@angry', 900, 1450, 1480, CAMP, -.3); light(L, 250, 900, 700, C(255, 120, 30), .3); return L
def i11():
    L = view('4'); [who(L, 'humans/' + n, x, y, h, SNOW, .5, f, r=.8) for n, x, y, h, f in (('bowman@laugh', 260, 960, 740, 0), ('swordsman-2@cheer', 560, 930, 680, 0), ('sergeant@cheer', 1390, 960, 760, 1))]; who(L, K + '@laugh', 980, 1020, 900, SNOW, .5); return L
def i12():
    L = view('illyos.png'); who(L, K + '@sad', 1330, 1060, 860, SNOW, -.5, True); return L
def i13():
    L = view('illyos.png', 560, 470, 1.7, 3, .8); thing(L, 'map', 560, 830, 640, SNOW, -6); thing(L, 'potion', 1180, 830, 620, SNOW, 5, (C(255, 196, 70), 380, .6)); sparks(L, 1180, 700, 170, 300, 60); return L
def i14():
    L = view('4', 800, 520, 1.15); light(L, 1050, 720, 560, C(255, 190, 80), .55); put(L, 'prop_house', 1080, 735, 620, SNOW[0], SNOW[1] * 1.2, -.4, rot=-3, fade=.12, sat=.95); light(L, 1050, 740, 380, C(255, 186, 74), .55); light(L, 1050, 750, 170, C(255, 216, 130), .5); sparks(L, 1060, 760, 330, 330, 260)
    pose(L, 'drink', 330, 930, 820, SUN, .6, True); return L
def i15():
    L = view('7'); who(L, 'humans/swordsman-2', 1470, 930, 560, SUN, -.5, k=.95); who(L, 'humans/spearman', 1250, 920, 480, SUN, -.5, k=.9); who(L, K + '@proud', 280, 1010, 820, SUN, .6); return L
def r1():
    L = view('fallen'); who(L, 'undead/ghoul@scared', 1290, 1030, 860, FIRE, -.5, False, None); pose(L, 'point', 530, 930, 850, FIRE, .5); return L
def r2():
    L = view('goblin', 800, 420, 1.15); who(L, 'undead/ghoul', 1310, 1040, 860, SUN, -.5, True, None, k=.95); who(L, 'goblins/impaler', 190, 930, 640, SUN, .5, False, None); who(L, 'goblins/rouser', 470, 960, 720, SUN, .5, False, None); thing(L, 'chest', 850, 895, 420, SUN, 0, (C(255, 206, 90), 330, .5)); return L
def r3():
    L = view('fallen', 800, 400, 1.3, 1.5, .9); who(L, K + '@shout', 980, 1850, 1950, FIRE, .3); return L
def r4():
    L = view('fallen'); pose(L, 'monach', 915, 800, 420, FIRE, -.5, k=.95); return L
def r5():
    L = view('fallen', 900, 400, 1.2, 1); who(L, K + '@smug', 860, 1440, 1480, FIRE, .4); return L
def r6():
    L = view('goblin'); who(L, K + '@angry', 300, 1030, 880, SUN, .6); who(L, 'humans/swordsman-2@worry', 1460, 930, 560, SUN, -.5); return L
def w1():
    L = view('knight.png'); who(L, K + '@sad', 1410, 1040, 780, SNOW, -.5, True); return L
def w2():
    L = view('knight.png', 1000, 400, 1.35, 2); who(L, K + '@laugh', 1170, 1230, 1130, SNOW, -.5, True); thing(L, 'plan', 480, 800, 500, SNOW, -6); return L
def a1():
    L = view('goblin', 760, 470, 1.6, 1.4, .95); pose(L, 'yeev', 1090, 885, 680, SUN, -.5, k=1.25); light(L, 1070, 705, 150, C(90, 255, 160), .5); who(L, K + '@proud', 330, 1030, 880, SUN, .5); return L
def a2():
    L = view('goblin', 800, 420, 1.2, 1); light(L, 1085, 190, 420, C(90, 255, 170), .45); pose(L, 'wand', 830, 930, 860, SUN, .4); light(L, 1085, 190, 190, C(120, 255, 180), .4); sparks(L, 1085, 300, 120, 150, 50, C(110, 255, 170)); return L
def a3():
    L = view('goblin', 900, 420, 1.3, 1.2, .75, C(255, 190, 170)); who(L, K + '@angry', 860, 1440, 1480, FIRE, -.4); return L
def a4():
    L = view('wood'); t = C(196, 232, 214) * .96, C(74, 104, 108), C(150, 255, 200) * .7
    who(L, 'elves/captain', 330, 930, 690, t, .2, False, None, hz=(C(60, 90, 90), .14)); who(L, 'elves/sorceress', 1290, 930, 690, t, .2, True, None, hz=(C(60, 90, 90), .14)); who(L, 'elves/high-lord', 810, 960, 850, t, .2, False, None); return L
WOOD = C(200, 232, 214), C(84, 110, 112), C(150, 255, 200) * .6
HALL = C(255, 232, 196), C(112, 106, 104), C(255, 214, 140) * .5
PINK = C(255, 130, 214)
MAGIC = C(255, 236, 236) * 1.12, C(150, 130, 146), C(255, 170, 230) * .6
def h1():
    L = view('wood'); pose(L, 'horse', 1090, 880, 700, MAGIC, -.5); sparks(L, 1090, 700, 260, 300, 50, PINK); who(L, K + '@shock', 330, 1010, 840, WOOD, .5); return L
def h2():
    L = view('wood', 800, 420, 1.3, 1.5); pose(L, 'horse', 1020, 1560, 1500, MAGIC, -.5); return L
def h3():
    L = view('wood'); [(light(L, x, 560, 300, PINK, .35), pose(L, n, x, y, h, MAGIC, -.5, f)) for n, x, y, h, f in (('horse3', 290, 800, 470, 0), ('horse', 1330, 790, 490, 0), ('horse2', 810, 890, 800, 0))]; sparks(L, 800, 820, 480, 400, 160, PINK); return L
def h4():
    L = view('wood'); pose(L, 'rider', 1060, 890, 820, MAGIC, -.5); who(L, K + '@laugh', 340, 1010, 840, WOOD, .5); return L
def l1():
    L = view('s_hall.png'); pose(L, 'lapa1', 1160, 880, 640, HALL, -.4); who(L, K + '@angry', 400, 1020, 900, HALL, .5); return L
def l2():
    L = view('s_hall.png', 800, 380, 1.3, 1.5, .9); pose(L, 'lapa2', 800, 1260, 1230, HALL, -.4); return L
def l3():
    L = view('s_alley.png', 960, 420, 1.15); pose(L, 'lapa3', 1230, 1010, 870, HALL, -.4); who(L, K + '@smug', 330, 1020, 880, HALL, .5); return L
def l4():
    L = view('s_hall.png', 900, 380, 1.3, 1.5, .9); who(L, K + '@shock', 420, 1050, 930, HALL, .5); pose(L, 'lapa2', 1190, 1240, 1000, HALL, -.4); return L
def l5():
    L = view('s_hall.png', 700, 380, 1.4, 2, .7, C(255, 180, 160)); who(L, K + '@shout', 860, 1850, 1950, FIRE, .3); return L
def l6(): return view('s_batyah.png')
def l7():
    L = view('s_hall.png', 800, 420, 1.2, 2, .45, C(255, 190, 170)); who(L, K + '@angry', 860, 1440, 1480, FIRE, -.4, k=.85); return L
def l8(): return view('s_storm.png')
def l9():
    L = view('s_pyre.png', 0, 500, 1.12); pose(L, 'torch', 205, 930, 800, CAMP, .6, True); light(L, 800, 560, 420, C(255, 130, 40), .18); sparks(L, 800, 420, 110, 260, 60, C(255, 170, 70)); return L
def l10():
    L = view('s_batyah.png'); who(L, K + '@proud', 360, 1020, 860, SUN, .5); return L
SCENES = {'intro_%02d' % n: globals()['i%02d' % n] for n in range(1, 16)}; SCENES.update({'rizhon_%d' % n: globals()['r%d' % n] for n in range(1, 7)}); SCENES.update(road_1=w1, road_2=w2, amsterdam_1=a1, amsterdam_2=a2, amsterdam_3=a3, amsterdam_4=a4, **{'horse_%d' % n: globals()['h%d' % n] for n in range(1, 5)}, **{'lapa_%d' % n: globals()['l%d' % n] for n in range(1, 11)})


def grade(c, n, seed):
    """One old print look for figures and land: a little paper grain, warm blacks."""
    g = np.random.default_rng(seed).normal(0, 1, (H // 2, W // 2)).astype('f4'); g = np.asarray(Image.fromarray(g).resize((W, H), Image.BICUBIC)); c = np.clip(c, 0, 1.2); c = np.where(c > .82, .82 + .18 * np.tanh((c - .82) / .18), c)
    return np.clip(c * .975 + C(14, 11, 12) + (g * n)[..., None], 0, 1)


if __name__ == '__main__':
    for k in ARG[3:]:
        c = f2i(grade(SCENES[k]()[0], .005, list(SCENES).index(k))); c.resize((1600, 900), Image.LANCZOS).save('%s/c_%s.jpg' % (WORK, k), quality=90)
        if not TEST: p = '%s/%s.webp' % (WORK, k); c.resize((2048, 1152), Image.LANCZOS).save(p, quality=82, method=6); print(k, os.path.getsize(p) // 1024)
