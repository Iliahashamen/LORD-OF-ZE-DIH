"""Second step of bake_island.py: towns, camp, port, forests, smoke, glow, then the brush finish."""
import json, os, time
import numpy as np
import bake, paint
from paint import *
from PIL import Image
G_ = None
METAL, DARK, COPPER, GLOW, STONE, SHELL, VEIN, BONE = range(8)


def mn(ds):
    D = np.stack([d for d, _ in ds], -1); k = D.argmin(-1); return np.take_along_axis(D, k[..., None], -1)[..., 0], np.array([m for _, m in ds])[k]


def cone(p, c, r0, r1, h):
    """Upright tapered cylinder standing on c."""
    y = p[..., 1] - c[1]; t = np.clip(y / h, 0, 1); d = np.hypot(p[..., 0] - c[0], p[..., 2] - c[2]) - (r0 + (r1 - r0) * t); return np.maximum(d * .92, np.maximum(-y, y - h))


def ell(p, c, r): q = (p - np.array(c)) / np.array(r); k = np.linalg.norm(q, axis=-1); return (k - 1) * min(r) * .9


def limb(p, a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float); ab = b - a; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); return (np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)) * .85


def foundry(p):
    d = [(box(p, (0, .6, 0), (1.5, .6, .9), .04), STONE), (box(p, (-.2, 1.45, .1), (1.0, .3, .7), .04), METAL), (box(p, (0, 1.2, 0), (1.56, .05, .96), .02), COPPER)]
    for x, z, h, r in ((-1.0, .4, 3.4, .24), (-.35, .5, 2.9, .2), (.3, .45, 3.9, .26)): d += [(cone(p, (x, 1, z), r * 1.35, r, h - 1), DARK), (cyl(p, (x, h - .1, z), r * 1.2, .09), COPPER), (cyl(p, (x, h * .62, z), r * 1.35, .06), COPPER)]
    d += [(np.minimum(cyl(p, (1.25, .75, -.35), .55, .75), ell(p, (1.25, 1.5, -.35), (.55, .34, .55))), METAL), (cyl(p, (1.25, .9, -.35), .59, .05), COPPER)]
    for x in (-1.05, -.45, .15): d.append((box(p, (x, .62, -.9), (.2, .3, .05), .02), GLOW))
    d += [(limb(p, (1.2, 1.8, -.3), (.4, 1.9, .1), .08, .08), COPPER), (box(p, (0, .04, 0), (1.9, .06, 1.25), .02), DARK)]; return mn(d)


def pylon(p):
    d = [(cone(p, (0, 0, 0), .62, .30, 2.7), STONE), (cyl(p, (0, 2.75, 0), .46, .12), COPPER), (cyl(p, (0, .9, 0), .58, .07), COPPER), (ell(p, (0, 3.1, 0), (.34, .30, .34)), METAL), (ell(p, (0, 3.1, -.13), (.25, .2, .27)), GLOW), (cone(p, (0, 3.35, 0), .07, .02, .7), DARK)]
    for a in range(4): t = a * np.pi / 2 + .78; d.append((limb(p, (np.cos(t) * .85, 0, np.sin(t) * .85), (np.cos(t) * .36, 1.9, np.sin(t) * .36), .10, .07), DARK))
    return mn(d)


def domehall(p):
    r = np.hypot(p[..., 0], p[..., 2]); a = np.arctan2(p[..., 2], p[..., 0]); rib = np.abs((a / (np.pi / 6)) % 1 - .5) * r * .52
    dm = ell(p, (0, 1.0, 0), (1.45, 1.35, 1.45)); d = [(np.maximum(dm, -(p[..., 1] - .9)), METAL), (np.maximum(np.maximum(dm - .06, .24 * r - .02 - rib * .0 - 99), 9) * 0 + 9, METAL), (cyl(p, (0, .5, 0), 1.6, .5), STONE), (cyl(p, (0, 1.02, 0), 1.66, .07), COPPER), (cyl(p, (0, 2.4, 0), .40, .16), COPPER), (cone(p, (0, 2.5, 0), .30, .05, 1.2), DARK), (ell(p, (0, 3.75, 0), (.17, .17, .17)), GLOW)]
    d.append((np.maximum(dm - .05, .07 - np.minimum(rib, 9)) * 1. if False else np.maximum(np.maximum(dm - .05, np.abs((a / (np.pi / 4)) % 1 - .5) * r * .785 - .05), -(p[..., 1] - 1)) * .8, COPPER))
    for x, z in ((-1.75, -.9), (1.75, -.9), (-1.6, 1.1), (1.6, 1.1)): d += [(cone(p, (x, 0, z), .40, .32, 2.1), STONE), (cyl(p, (x, 2.1, z), .42, .09), COPPER), (ell(p, (x, 2.2, z), (.32, .42, .32)), METAL), (box(p, (x, 1.3, z - .36), (.07, .22, .06)), GLOW)]
    d += [(box(p, (0, .5, -1.55), (.42, .52, .2), .04), DARK), (box(p, (0, .42, -1.74), (.26, .36, .04), .02), GLOW)]
    for x in (-1.05, -.75, .75, 1.05): d.append((box(p, (x, .55, -1.27 - .15 * (abs(x) < .9)), (.07, .2, .12)), GLOW))
    return mn(d)


def block(p):
    q = p.copy(); hull = np.maximum(np.hypot(q[..., 0], (q[..., 1] - .5) * 1.1) - .78, np.abs(q[..., 2]) - 1.05); hull = np.maximum(hull, -q[..., 1]); d = [(np.maximum(hull * .9, -(q[..., 1] - .5)), METAL), (box(p, (0, .28, 0), (.80, .28, 1.05), .03), STONE)]
    for z in (-1.0, 0, 1.0): d.append((np.maximum(np.maximum(np.abs(np.hypot(q[..., 0], (q[..., 1] - .5) * 1.1) - .80) - .05, np.abs(q[..., 2] - z) - .07), -q[..., 1] + .4), COPPER))
    d += [(box(p, (0, .38, -1.08), (.22, .34, .05), .02), GLOW), (cone(p, (.35, .9, .5), .12, .10, 1.0), DARK), (cyl(p, (.35, 1.9, .5), .15, .05), COPPER)]; return mn(d)


def spire(p):
    y = p[..., 1]; tw = y * .55; q = np.stack([p[..., 0] * np.cos(tw) - p[..., 2] * np.sin(tw), y, p[..., 0] * np.sin(tw) + p[..., 2] * np.cos(tw)], -1); a = np.arctan2(q[..., 2], q[..., 0]); r = np.hypot(q[..., 0], q[..., 2])
    rad = 1.05 * np.exp(-y * .55) + .10 + .14 * np.sin(y * 3.0) * np.exp(-y * .25); lob = 1 + .16 * np.cos(a * 5); d0 = np.maximum((r - rad * lob) * .5, np.maximum(-y, y - 4.8)); d = [(d0, SHELL), (np.maximum((r - rad * lob - .02) * .5, np.maximum(np.abs(np.abs((a * 5 / (2 * np.pi)) % 1 - .5) - .5) * r - .035, np.maximum(.3 - y, y - 4.4))), VEIN)]
    for i, (h, s) in enumerate(((1.0, .52), (2.0, .38), (3.1, .27))): t = i * 2.3 + 3.6; x, z = np.cos(t) * (.75 - i * .14), np.sin(t) * (.75 - i * .14); d += [(ell(p, (x, h, z), (s, s * 1.15, s)), SHELL), (ell(p, (x * 1.12, h + .02, z * 1.12 - s * .28), (s * .78, s * .8, s * .78)), VEIN)]
    for i in range(6): t = i * 1.047 + .3; d.append((np.minimum(limb(p, (np.cos(t) * .7, .5, np.sin(t) * .7), (np.cos(t) * 1.5, .55, np.sin(t) * 1.5), .16, .12), limb(p, (np.cos(t) * 1.5, .55, np.sin(t) * 1.5), (np.cos(t) * 1.85, 0, np.sin(t) * 1.85), .12, .07)), BONE))
    d.append((ell(p, (0, 4.95, 0), (.22, .34, .22)), VEIN)); return mn(d)


def pod(p):
    r = np.hypot(p[..., 0], p[..., 2]); a = np.arctan2(p[..., 2], p[..., 0]); e = ell(p, (0, .85, 0), (.78, 1.05, .78)); d = [(e + .03 * np.cos(a * 9) * (r > .1), SHELL), (ell(p, (0, .75, -.42), (.34, .44, .42)), VEIN), (ell(p, (0, 1.85, 0), (.16, .22, .16)), VEIN)]
    for i in range(5): t = i * 1.257 + .2; d.append((limb(p, (np.cos(t) * .5, .45, np.sin(t) * .5), (np.cos(t) * 1.15, 0, np.sin(t) * 1.15), .13, .06), BONE))
    return mn(d)


def crystal(p):
    d = []
    for x, z, h, lx, lz, r in ((0, 0, 2.3, .15, .1, .30), (.45, -.1, 1.5, .8, -.2, .22), (-.42, .05, 1.7, -.7, .1, .24), (.1, -.42, 1.0, .1, -.6, .2), (-.2, .4, 1.3, -.2, .6, .2)):
        ax = np.array([lx, h, lz]); L = np.linalg.norm(ax); ax /= L; q = p - np.array([x, 0, z]); t = q @ ax; s = q - t[..., None] * ax; w = np.maximum.reduce([np.abs(s @ np.array([np.cos(k), 0, np.sin(k)])) for k in (0, 1.047, 2.094)]); d.append((np.maximum(np.maximum(w - r, -t), (w * 1.2 + t - L) * .6) * .85, VEIN))
    d.append((ell(p, (0, 0, 0), (1.0, .22, .9)), BONE)); return mn(d)


def lighthouse(p):
    d = [(cone(p, (0, .3, 0), .55, .33, 3.0), 8), (cyl(p, (0, 3.35, 0), .46, .07), DARK), (cyl(p, (0, 3.65, 0), .24, .26), GLOW), (cone(p, (0, 3.92, 0), .42, .03, .55), COPPER), (cyl(p, (0, .15, 0), .85, .2), STONE)]
    for y in (1.1, 2.1): d.append((cone(p, (0, y, 0), .55 - .0733 * (y - .3) + .015, .55 - .0733 * (y + .15) + .015, .45), COPPER))
    return mn(d)


def quay(p):
    d = [(box(p, (0, .32, 0), (.55, .06, 3.2), .01), 9)]; q = p.copy(); q[..., 2] = np.clip(q[..., 2], -3.1, 3.1); q[..., 2] = (q[..., 2] + 40.4) % .8 - .4; x = np.abs(q[..., 0]) - .47; d.append((np.maximum(np.maximum(np.hypot(x, q[..., 2]) - .07, np.abs(p[..., 1] - .1) - .45), np.abs(p[..., 2]) - 3.1), 9)); return mn(d)


def look(p, n, m):
    g = noise3(p, .5, 1) * .5 + noise3(p, .15, 2) * .3 + noise3(p, .05, 3) * .2
    al = np.array([[.56, .55, .56], [.25, .24, .25], [.66, .43, .25], [2.6, 1.15, .32], [.58, .54, .49], [.26, .22, .33], [.30, 1.55, .95], [.36, .36, .34], [.82, .78, .70], [.42, .30, .20]])[m] * (.62 + .72 * g)[:, None]
    seam = (m == METAL) & ((np.abs(p[:, 1] * 3.3 % 1 - .5) > .46) | (np.abs(np.arctan2(p[:, 2], p[:, 0]) * 3.2 % 1 - .5) > .47)); al = np.where(seam[:, None], al * .55, al); bricks = (m == STONE) & (np.abs(p[:, 1] * 4 % 1 - .5) > .44); return np.where(bricks[:, None], al * .7, al)


PROPS = {'foundry': (foundry, (0, 1.75, 0), 4.6), 'pylon': (pylon, (0, 1.9, 0), 4.6), 'domehall': (domehall, (0, 1.7, 0), 5.4), 'block': (block, (0, .8, 0), 3.2), 'spire': (spire, (0, 2.4, 0), 6.0), 'pod': (pod, (0, .95, 0), 3.0), 'crystal': (crystal, (0, 1.0, 0), 3.2), 'lighthouse': (lighthouse, (0, 2.1, 0), 5.0), 'quay': (quay, (0, .3, 0), 5.2)}


def prop(name, turn=0.):
    p = os.path.join(G_['WORK'], 'prop_%s_%d.png' % (name, turn * 100))
    if not os.path.exists(p):
        f, t, size = PROPS[name]; R = np.array([[np.cos(turn), 0, np.sin(turn)], [0, 1, 0], [-np.sin(turn), 0, np.cos(turn)]]); sc = lambda q: f((q - np.array([t[0], 0, t[2]])) @ R.T); d = 16.; e = np.radians(33)
        rgb, m, _, _ = sdf_render(sc, (t[0], t[1] + d * np.sin(e), t[2] - d * np.cos(e)), t, 2 * np.arctan(size / 2 / d), (-.7, .62, -.40), C(255, 232, 200) * 1.35, C(128, 138, 160) * .72, w=640, h=640, steps=90, far=40, tex=lambda p, n, m: look((p - np.array([t[0], 0, t[2]])) @ R.T, n, m))
        q = np.dstack([np.clip(rgb, 0, 1) * m[..., None], m]).reshape(320, 2, 320, 2, 4).mean((1, 3)); q[..., :3] /= np.clip(q[..., 3:], .02, 1); im = Image.fromarray((np.clip(q, 0, 1) * 255).astype(np.uint8)); im = im.crop(im.getbbox()); im.save(p); print('prop', name, im.getbbox(), flush=True)
    return Image.open(p).convert('RGBA')


def run(g):
    global G_; G_ = g; S, W, H, PW = g['S'], g['W'], g['H'], g['PW']; WORK = g['WORK']; t0 = time.time(); TOWN, CAMP, ROAD = g['TOWN'], g['CAMP'], g['ROAD']
    z = np.load(os.path.join(WORK, 'terrain.npz')); h, sd, road = z['h'], z['sd'], z['road']; q = np.load(os.path.join(WORK, 'land%d.npz' % W)); B = q['c'].astype(np.float64); snow = q['snow']
    L = Land.__new__(Land); L.h, L.cam, L.hor, L.f, L.w, L.hh = np.maximum(h, 0), g['CAM'], g['HOR'] * S, g['F'] * S, W, H; ground = g['ground']; rg = np.random.default_rng(17)
    LI, AM = C(255, 232, 198) * 1.10, C(112, 124, 150); hz = C(176, 190, 202); sharp = np.zeros((H, W))

    def put(im, px, py, hh, sat=.72, li=1., lift=1., shadow=(.62, .10, .5), flip=False, grid=None, base=0., tint=None):
        """Feet at picture pixel (px, py) or at a grid point; hh = height in picture pixels at the middle row."""
        x, y = grid if grid else ground(px, py, float(at(h, *ground(px, py)))); X, Y, s, _ = L.proj(x, y); hh = hh * s / S * S
        if hh < 3: return X, Y, s
        r = int(hh * 1.6 * max(1, im.width / im.height)) + 12; x0, y0, x1, y1 = max(int(X) - r, 0), max(int(Y - hh * 1.2) - 12, 0), min(int(X) + r, W), min(int(Y + hh * .7) + 12, H)
        if x1 - x0 < 8 or y1 - y0 < 8: return X, Y, s
        k = .40 * ss(.36, -.06, Y / H); a = LI * li * (1 if tint is None else tint)
        stage(B[y0:y1, x0:x1], im, X - x0, Y - y0, hh, a, AM * li * (1 if tint is None else tint), -.75, hz, float(k), sat, None, shadow, flip, lift, None, base); return X, Y, s
    at = lambda g_, x, y: g_[int(np.clip(y, 0, g_.shape[0] - 1)), int(np.clip(x, 0, g_.shape[1] - 1))]
    ok = lambda x, y, e=9., rd=13.: at(h, x, y) > 1.5 and at(sd, x, y) > e and at(road, x, y) > rd and at(h, x - 9, y) > 0 and at(h, x + 9, y) > 0 and at(h, x, y + 8) > 0 and at(h, x, y - 5) > 0
    gb = lambda n: pic(GB + n + '.png', False); hb = lambda n: pic(HB + n + '.png')
    half = [hb('house_halftimber_front_' + c) for c in 'abc'] + [hb('house_halftimber_gable')]; Q = []                 # (grid y, image, px, py, height, options)
    add = lambda im, x, y, hh, **o: Q.append((y, im, x, y, hh, o))

    def scatter(town, kinds, n, rx, ry, gap, inner=0., seed=0, **o):
        """Houses on the free ground of a town, bigger ones first claimed by hand through `taken`."""
        r = np.random.default_rng(seed); cx, cy = ground(*TOWN[town]); k = 0
        for _ in range(n * 60):
            a = r.random() * 6.28; d = (inner + (1 - inner) * r.random()) ** .5; x, y = cx + np.cos(a) * rx * d, cy + np.sin(a) * ry * d
            if ok(x, y) and all(np.hypot((x - u) / 1.05, (y - v) * 1.0) > (gap + w) for u, v, w in taken):
                im, hh = kinds[r.integers(0, len(kinds))]; taken.append((x, y, 0)); add(im, x, y, hh * r.uniform(.9, 1.1), flip=bool(r.random() < .35), **o); k += 1
                if k >= n: return

    def big(town, im, dx, dy, hh, w, **o): cx, cy = ground(*TOWN[town]); taken.append((cx + dx, cy + dy, w)); add(im, cx + dx, cy + dy, hh, **o)
    taken = []
    # 1 RIZHON: a snowy orc village behind a stone wall
    big('rizhon', gb('orchall'), 0, 62, 132, 34); cx, cy = ground(*TOWN['rizhon'])
    big('rizhon', gb('gate'), 0, -92, 54, 26); wall = pic(GB + 'wall.png', False).resize((256, 100))
    for i in range(1, 4):
        for s in (-1, 1): big('rizhon', wall, s * (20 + 40 * i), -92 + 5 * i * i, 26, 14) if ok(cx + s * (20 + 40 * i), cy - 92 + 5 * i * i, 9, 0) else None
    for s in (-1, 1): big('rizhon', gb('walltower'), s * 40, -94, 50, 12); big('rizhon', gb('walltower'), s * 162, -44, 50, 14) if ok(cx + s * 162, cy - 44) else None; big('rizhon', gb('orc_tower'), s * 150, 96, 58, 16)
    big('rizhon', gb('orc_market'), -72, -14, 44, 24); big('rizhon', gb('orc_farmhouse'), 230, -60, 40, 20); big('rizhon', gb('farm'), 250, -8, 34, 28); big('rizhon', gb('farm'), -232, 20, 34, 28)
    scatter('rizhon', [(gb('orc_hut'), 40), (gb('orc_hut'), 37), (gb('orc_farmhouse'), 46)], 20, 165, 118, 31, seed=1)
    # 2 NEW AMSTERDAM: gabled rows on the canals
    dark = thaw(gb('orchall'), (.52, .30, .26)); tw = thaw(gb('orc_tower'), (.62, .32, .27)); red = lambda im: hue(im, .06, .03, .06, .9, .95); am = [(half[1], 46), (half[2], 48), (half[3], 46), (red(half[1]), 48), (gb('house'), 47), (half[2], 50)]
    big('amsterdam', dark, 0, 18, 150, 30); big('amsterdam', thaw(gb('orc_market'), (.7, .6, .5)), 52, -28, 42, 18); big('amsterdam', gb('barracks'), 122, 60, 74, 20); big('amsterdam', tw, -196, -86, 66, 13); big('amsterdam', tw, 214, -92, 66, 13); big('amsterdam', tw, 205, 126, 66, 13)
    cx, cy = ground(*TOWN['amsterdam'])
    for ring, off, st in ((64, 17, 27), (64, -15, 28), (128, 17, 27), (128, -16, 27)):            # houses follow the round canals
        rr = ring + off; k = int(2 * np.pi * rr * 1.18 / st)
        for i in range(k):
            t = i / k * 6.283; c_, s_ = np.cos(t), np.sin(t); n_ = (abs(c_) ** 3 + abs(s_) ** 3) ** (1 / 3); x, y = cx + c_ / n_ * rr * 1.35, cy + s_ / n_ * rr
            if ok(x, y, 10, 14) and all(np.hypot((x - u), (y - v)) > 19 + w for u, v, w in taken): im, hh = am[(i * 7 + ring + off) % len(am)]; taken.append((x, y, 0)); add(im, x, y, hh * (.92 + .16 * ((i * 37) % 11) / 11))
    for dx, dy in ((-300, 60), (290, 20), (330, 110), (-250, -130), (-330, -40)): big('amsterdam', hb('windmill'), dx, dy, 62, 26)
    # 3 BOMBOKLAT: orc palisades around cyborg furnaces
    soot = lambda im, k=(.34, .30, .30): thaw(im, k); big('bomboklat', soot(gb('orchall')), -24, 44, 150, 34, li=.80, sat=.5); big('bomboklat', prop('foundry'), 100, 20, 118, 46); big('bomboklat', prop('foundry', .5), -136, 34, 104, 44); big('bomboklat', prop('pylon'), 32, -66, 84, 18); big('bomboklat', prop('pylon'), -190, -48, 84, 18); big('bomboklat', prop('pylon'), 196, 82, 84, 18)
    big('bomboklat', prop('block', .4), 172, -46, 48, 28); big('bomboklat', prop('block', -.5), -74, -78, 48, 28); big('bomboklat', prop('foundry', -.4), 40, 128, 100, 40); big('bomboklat', soot(gb('siegeyard')), 110, -92, 48, 28, li=.8)
    scatter('bomboklat', [(soot(gb('orc_hut')), 36), (soot(gb('orc_farmhouse')), 44), (soot(gb('smithy')), 40), (hb('storehouse_b'), 36), (soot(gb('orc_tower')), 60)], 30, 210, 150, 27, seed=3, li=.78, sat=.5)
    # 4 TELKA BIB: domes, pylons, furnaces, straight rows
    big('telka', prop('domehall'), 0, 36, 128, 62)
    for s in (-1, 1): big('telka', prop('pylon'), s * 104, -8, 92, 18); big('telka', prop('pylon'), s * 196, 70, 88, 18); big('telka', prop('foundry', .3 * s), s * 150, 34, 92, 40)
    for i in range(-3, 4):
        for j, dy in enumerate((-52, -98)):
            if i or j == 1: big('telka', prop('block', (.45, -.45)[(i + j) % 2]), i * 60 + 22 * j, dy, 44, 20) if ok(*(np.array(ground(*TOWN['telka'])) + (i * 60 + 22 * j, dy))) else None
    for i in range(-2, 3): big('telka', prop('block', .45), i * 66, 122, 44, 20)
    # 5 YORKINSHTAK: grown, not built
    big('yorkinshtak', prop('spire'), 0, 40, 196, 40); big('yorkinshtak', prop('spire', 1.), -128, 74, 118, 28); big('yorkinshtak', prop('spire', 2.), 138, 62, 126, 28); big('yorkinshtak', prop('spire', 3.), 92, -70, 92, 24)
    scatter('yorkinshtak', [(prop('pod'), 48), (prop('pod', .7), 42), (prop('pod', -.6), 54), (prop('crystal'), 44)], 30, 230, 165, 30, seed=5)
    r = np.random.default_rng(8); cx, cy = ground(*TOWN['yorkinshtak'])
    for i in range(46):
        a, d = r.random() * 6.28, r.uniform(1.15, 2.1); x, y = cx + np.cos(a) * 230 * d, cy + np.sin(a) * 180 * d
        if ok(x, y): add(prop('crystal', (0, 1., 2.)[i % 3]), x, y, r.uniform(16, 38))
    # BAT YAH: a white port on the south bay
    white = lambda im: thaw(im, (.95, .92, .86)); keep = thaw(pic(GB + 'humanhall.png', False), (.60, .50, .40)); big('batyah', hue(keep, .61, .10, .1, .8, .9), -14, 44, 112, 28); big('batyah', prop('lighthouse'), 196, -66, 88, 14)
    scatter('batyah', [(half[0], 40), (half[1], 42), (hb('storehouse_front'), 34), (half[2], 42), (half[0], 42)], 24, 165, 85, 24, seed=6)
    # DYSON's camp
    cx, cy = ground(*CAMP)
    for im, dx, dy, hh in ((gb('camp'), -30, 16, 40), (gb('camp'), 34, 10, 36), (gb('flag_human'), 4, 34, 58), (decor('wagon'), 50, -22, 18), (decor('logs'), -44, -20, 12)): taken.append((cx + dx, cy + dy, 14)); add(im, cx + dx, cy + dy, hh)
    # forests
    pines = [decor('pine_' + c) for c in 'abcde']; green = [thaw(p, (.24, .33, .20)) for p in pines]; leaf = [hb('tree_08'), hb('tree_14'), hb('tree_02')]; bare = [decor('bare_' + c) for c in 'abcd']
    fo = fbm(g['GW'] // 4, g['GH'] // 4, 55, 401, 5); fo2 = fbm(g['GW'] // 4, g['GH'] // 4, 12, 402, 3); slope = np.hypot(*np.gradient(blur(L.h, 3))); yx, yy_ = ground(*TOWN['yorkinshtak']); bx, by = ground(*TOWN['bomboklat']); tx, ty = ground(*TOWN['telka']); cells = {}
    for u, v, w in taken: cells.setdefault((int(u // 60), int(v // 60)), []).append((u, v, w))
    r = np.random.default_rng(9); n = 0
    for _ in range(60000):
        x, y = r.uniform(300, 3400), r.uniform(60, 3000); i, j = int(y / 4), int(x / 4); sn = at(snow, x / 4, y / 4); need = .53 + .10 * np.exp(-(((x - bx) / 420) ** 2 + ((y - by) / 340) ** 2)) + .09 * np.exp(-(((x - tx) / 460) ** 2 + ((y - ty) / 340) ** 2)) - .03 * (sn > .4)
        if fo[i, j] + (fo2[i, j] - .5) * .16 < need or not ok(x, y, 14, 15) or slope[int(y), int(x)] > 1.1: continue
        c = (int(x // 60), int(y // 60)); near_ = [q_ for a in (-1, 0, 1) for b in (-1, 0, 1) for q_ in cells.get((c[0] + a, c[1] + b), ())]
        if any(np.hypot(x - u, y - v) < 11 + w * 1.1 for u, v, w in near_): continue
        cells.setdefault(c, []).append((x, y, 0)); n += 1; al = np.exp(-(((x - yx) / 560) ** 2 + ((y - yy_) / 470) ** 2)); k = int(r.integers(0, 60))
        if al > .45: add(green[k % 5] if k % 4 else bare[k % 4], x, y, r.uniform(20, 30), tint=np.array([.55, .95, .95]) if k % 3 else np.array([.95, .65, 1.15]), sat=.5)
        elif sn > .4: add(pines[k % 5] if k % 9 else bare[k % 4], x, y, r.uniform(22, 32))
        elif fo2[i, j] > .47 or k % 5 == 0: add(green[k % 5], x, y, r.uniform(21, 31), tint=np.array([.95, 1., .8]))
        else: add(leaf[k % 3], x, y, r.uniform(17, 24), sat=.55, li=.72)
        if n > 3400: break
    print('pieces', len(Q), 'trees', n, time.time() - t0, flush=True)
    for y, im, x, _, hh, o in sorted(Q, key=lambda q_: -q_[0]): put(im, 0, 0, hh, grid=(x, y), **o)
    print('staged', time.time() - t0, flush=True)
    P = lambda name, dx=0, dy=0, dh=0: L.proj(*(np.array(ground(*(TOWN[name] if isinstance(name, str) else name))) + (dx, dy)), dh)

    def win(x, y, rx, ry, f):
        """Runs a full-frame painter of bake.py on a small window only."""
        x0, y0, x1, y1 = max(int(x - rx), 0), max(int(y - ry), 0), min(int(x + rx), W), min(int(y + ry), H); w_, h_ = bake.W, bake.H; bake.W, bake.H = x1 - x0, y1 - y0
        try: f(B[y0:y1, x0:x1], x - x0, y - y0)
        finally: bake.W, bake.H = w_, h_
    # port: quays and ships
    for (px, py), t in (((1560, 1338), .15), ((1625, 1336), -.1)):
        im = prop('quay', t); hh = 74 * S; b0 = B[int((py + 50) * S - hh - 20):int((py + 50) * S + 20), int((px - 90) * S):int((px + 90) * S)]; stage(b0, im, 90 * S, hh + 20, hh, LI, AM, -.75, None, 0, .7, None, None)
    for px, py, s, c in ((1512, 1392, .42, 0), (1668, 1398, .46, 1), (1590, 1470, .5, 0), (430, 1660, .5, 1), (2050, 1520, .42, 0), (250, 400, .36, 1), (2640, 330, .34, 0)):
        win(px * S, py * S, 60 * S, 70 * S, lambda b, x, y: (b.__imul__(1 - (.30 * np.exp(-(((np.arange(b.shape[1])[None] - x - 6 * S) / (32 * S * s / .45)) ** 2 + ((np.arange(b.shape[0])[:, None] - y + 1) / (6 * S)) ** 2)))[..., None]), bake.ship(b, x, y, s * S, C(62, 46, 36), C(196, 184, 156) if c else C(150, 74, 56), None, 0)))
    # chimneys, fires, strange light
    SMOKE = (('rizhon', 0, 62, 118, 1, 1), ('rizhon', -90, 20, 30, .6, 0), ('rizhon', 80, -20, 30, .6, 0), ('amsterdam', -110, 50, 40, .7, 0), ('amsterdam', 140, -60, 40, .7, 0), ('amsterdam', 10, 120, 40, .7, 0), ('bomboklat', 78, 26, 108, 1.5, 1), ('bomboklat', 104, 28, 112, 1.5, 1), ('bomboklat', -150, 38, 98, 1.4, 1), ('bomboklat', 40, 132, 92, 1.3, 1), ('telka', 140, 40, 84, 1.1, 1), ('telka', -152, 40, 84, 1.1, 1), ('batyah', -80, 20, 38, .6, 0))
    for t, dx, dy, dh, big_, dark_ in SMOKE:
        X, Y, s, _ = P(t, dx, dy, dh); win(X + 20 * S, Y - 50 * S * big_, 90 * S * big_, 80 * S * big_, lambda b, x, y: bake.smoke(b, x, y, 84 * s * big_, 9 * s * big_, C(66, 60, 60) if dark_ else C(196, 196, 200), .55 if dark_ else .42, int(X), .45))
    X, Y, s, _ = P(CAMP, 4, -8); win(X, Y, 90 * S, 70 * S, lambda b, x, y: bake.fire(b, x, y, 15 * s, 4, .35))
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); glow = lambda X, Y, r, c, a: B.__iadd__(c * (np.exp(-(((xx - X) / r) ** 2 + ((yy - Y) / (r * .62)) ** 2)) * a)[..., None])
    for dx, dy, r_, a in ((0, 0, 330, .11), (0, 30, 120, .15), (140, 60, 90, .12), (-130, 70, 90, .12), (90, -70, 70, .12)): X, Y, s, _ = P('yorkinshtak', dx, dy); glow(X, Y - 20 * s, r_ * s, C(80, 255, 170), a)
    X, Y, s, _ = P('yorkinshtak', 0, 40, 190)
    for i, (v0, a) in enumerate(((1., .13), (.35, .20))): u = np.abs(xx - X) / (s * (7 + 16 * v0) + np.clip(Y - yy, 0, None) * .055); B[:] = B + (C(130, 255, 200) * a * np.exp(-u ** 2)[..., None]) * (ss(8 * s, -8 * s, yy - Y) * ss(0, .16, yy / H) ** .7)[..., None]
    for dx, dy, r_, a in ((96, 14, 74, .30), (-140, 28, 70, .28), (40, 122, 66, .26), (0, 0, 260, .07)): X, Y, s, _ = P('bomboklat', dx, dy); glow(X, Y - 14 * s, r_ * s, C(255, 120, 40), a)
    for dx, dy, r_, a in ((0, 10, 70, .16), (-150, 26, 60, .16), (150, 26, 60, .16)): X, Y, s, _ = P('telka', dx, dy); glow(X, Y - 10 * s, r_ * s, C(255, 150, 60), a)
    bake_sauce = [(2130, 700, 34), (2420, 640, 26)]
    for x, y, r_ in bake_sauce: win(x * S, y * S, r_ * 1.6 * S, r_ * 1.4 * S, lambda b, u, v: bake.saucer(b, u, v, r_ * S, .0001))
    print('lights', time.time() - t0, flush=True)
    np.savez(os.path.join(WORK, 'props%d.npz' % W), B=B.astype(np.float32)); done(g, B, t0); data(g, L, SMOKE); cloud(os.path.join(g['HERE'], '..'))


def done(g, B, t0):
    W, H, WORK = g['W'], g['H'], g['WORK']; yy, xx = np.mgrid[0:H, 0:W]; v = np.hypot((xx / W - .5) * 1.0, (yy / H - .5) * .95); B[-3:] = B[-4]; B[:2] = B[2]; B = B * (1 - .42 * ss(.42, .74, v))[..., None]
    b, _ = finish(B, 11, 2, C(214, 200, 176), lev=(.045, .97, 1.02)); raw = np.clip((B - .045) / .925, 0, 1); raw = raw.mean(-1, keepdims=True) * .12 + raw * .88; b = b * .62 + raw * .38
    save(os.path.join(g['HERE'], '../island.webp'), b, q=84); save(os.path.join(WORK, 'island.jpg'), b, q=93); print('written', os.path.getsize(os.path.join(g['HERE'], '../island.webp')) // 1024, 'KB', time.time() - t0, flush=True)


def data(g, L, smoke):
    """Everything the game draws on top, in picture pixels."""
    S, ground, curve = g['S'], g['ground'], g['curve']; r1 = lambda q: [round(float(q[0]) / S, 1), round(float(q[1]) / S, 1)]
    on = lambda px, py, dx=0, dy=0, dh=0: r1(L.proj(*(np.array(ground(px, py)) + (dx, dy)), dh)); roads = {k: [on(x, y) for x, y in curve(v, 9)] for k, v in g['ROAD'].items()}
    d = {'towns': {k: on(*v) for k, v in g['TOWN'].items()}, 'camp': on(*g['CAMP']), 'front': {'rizhon': 84, 'amsterdam': 98, 'bomboklat': 112, 'telka': 78, 'yorkinshtak': 128, 'batyah': 78}, 'roads': roads,
         'smoke': [on(*g['TOWN'][t], dx, dy, dh) + [b, k] for t, dx, dy, dh, b, k in smoke] + [on(*g['CAMP'], 4, -8, 8) + [.5, 0]], 'birds': [[[300, 700], [1500, 380]], [[2300, 1500], [1100, 1560]], [[1150, 1000], [2100, 780]]]}
    json.dump(d, open(os.path.join(g['HERE'], '../island.json'), 'w'), separators=(',', ':'))


def cloud(out, n=512):
    """Seamless cloud noise for the shader."""
    f = np.hypot(np.fft.fftfreq(n)[:, None], np.fft.fftfreq(n)[None]) * n; f[0, 0] = 1; q = np.fft.fft2(np.random.default_rng(6).standard_normal((n, n))) * np.maximum(f, 2.5) ** -1.95 * np.exp(-(f / 70) ** 2); q[0, 0] = 0
    s = np.real(np.fft.ifft2(q)); s = s / s.std() * .17 + .5; Image.fromarray((np.clip(s, 0, 1) * 255).astype(np.uint8)).save(os.path.join(out, 'cloud.webp'), lossless=True, method=6)
