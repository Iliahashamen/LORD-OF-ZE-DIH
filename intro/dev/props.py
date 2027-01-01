"""Things people hold or find in the story pictures: mug, beer pack, socks, potion, wand, catapult (small solids) and map, blueprint (drawn). Run: props.py <work dir> [names]"""
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from paint import sdf_render, box, cyl, noise3, fbm, C
OUT = sys.argv[1]; L2 = np.linalg.norm


def rod(p, a, b, r): a, b = np.array(a, float), np.array(b, float); d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return L2(p - a - t[..., None] * d, axis=-1) - r
def pick(ds): D = np.stack([d for d, _ in ds], -1); k = D.argmin(-1); return np.take_along_axis(D, k[..., None], -1)[..., 0], np.array([m for _, m in ds])[k]
def tor(p, c, R, r): q = p - np.array(c); return np.hypot(np.hypot(q[..., 0], q[..., 1]) - R, q[..., 2]) - r


def mug(p):
    r = np.hypot(p[..., 0], p[..., 2]); ang = np.arctan2(p[..., 2], p[..., 0]); body = np.maximum(r - .52 - .025 * np.abs(np.cos(ang * 7)) - .05 * (0.9 - p[..., 1]), np.abs(p[..., 1] - .7) - .7) * .8
    foam = L2((p - np.array([0, 1.42, 0])) * [1, 1.7, 1], axis=-1) * .7 - .36
    for i in range(7): a = i * .9; foam = np.minimum(foam, L2(p - np.array([np.cos(a) * .36, 1.42 + .07 * (i % 3), np.sin(a) * .36]), axis=-1) - .2)
    foam = np.minimum(foam, rod(p, (-.3, 1.35, -.48), (-.34, .95, -.55), .07))
    return pick([(body, 0), (foam, 1)] + [(np.maximum(r - .60, np.abs(p[..., 1] - y) - .05), 2) for y in (.22, 1.12)] + [(np.maximum(tor(p * [1, .8, 1], (.68, .56, 0), .33, .075), .45 - p[..., 0]) * .8, 2)])
def pack(p):
    ds = []
    for i in range(3):
        for j in range(2): q = p - np.array([(i - 1) * .52, 0, (j - .5) * .52]); ds += [(cyl(q, (0, .62, 0), .21, .62) - .02, 3), (cyl(q, (0, 1.45, 0), .085, .28) - .01, 3), (cyl(q, (0, 1.78, 0), .10, .05), 2), (np.maximum(np.abs(np.hypot(q[..., 0], q[..., 2]) - .235) - .006, np.abs(q[..., 1] - .72) - .2), 5)]
    c = np.minimum.reduce([box(p, (0, .05, 0), (.9, .05, .62)), box(p, (0, .42, .6), (.9, .1, .04)), box(p, (0, .42, -.6), (.9, .1, .04)), box(p, (0, .18, -.6), (.9, .09, .04)), box(p, (.88, .42, 0), (.04, .1, .62)), box(p, (-.88, .42, 0), (.04, .1, .62)), box(p, (.86, .95, 0), (.04, .9, .06)), box(p, (-.86, .95, 0), (.04, .9, .06)), rod(p, (-.86, 1.9, 0), (.86, 1.9, 0), .06)])
    return pick(ds + [(c, 4)])
def sock(p, x):
    q = p - np.array([x, 0, 0]); return np.minimum(rod(q, (0, 1.6, 0), (0, .55, 0), .20), rod(q, (0, .5, 0), (-.5, .32, 0), .19)) - .02 * np.sin(q[..., 1] * 40) * .3
def socks(p): return pick([(sock(p, -.35), 6), (sock(p, .55), 6), (rod(p, (-1.3, 1.95, 0), (1.5, 1.9, 0), .035), 4), (rod(p, (-.35, 1.95, 0), (-.35, 1.7, 0), .06), 4), (rod(p, (.55, 1.95, 0), (.55, 1.7, 0), .06), 4)])
def potion(p): return pick([(L2(p - np.array([0, .72, 0]), axis=-1) - .68, 7), (cyl(p, (0, 1.55, 0), .2, .35) - .02, 8), (cyl(p, (0, 1.72, 0), .27, .05) - .02, 2), (cyl(p, (0, 2.0, 0), .19, .18) - .02, 4), (np.maximum(np.abs(L2(p - np.array([0, .72, 0]), axis=-1) - .70) - .015, box(p, (0, .72, -.6), (.36, .24, .5))), 5), (tor(p[..., [0, 2, 1]], (0, 0, 1.32), .25, .05), 2)])
def wand(p):
    t = p[..., 1]; w = rod(p, (.0, -1.6, 0), (0, 1.25, 0), .085) - .03 * np.sin(t * 9 + np.arctan2(p[..., 2], p[..., 0]) * 2); ds = [(w * .7, 4), (cyl(p, (0, -1.3, 0), .14, .32) - .02, 2), (L2(p - np.array([0, 1.72, 0]), axis=-1) - .30, 9)]
    for i in range(4): a = i * 1.57 + .5; c, s = np.cos(a), np.sin(a); ds += [(rod(p, (c * .08, 1.2, s * .08), (c * .40, 1.62, s * .40), .05), 2), (rod(p, (c * .40, 1.62, s * .40), (c * .22, 2.12, s * .22), .045), 2)]
    return pick(ds)
def catapult(p):
    q = np.stack([p[..., 0], p[..., 1], np.abs(p[..., 2])], -1); ds = [(box(q, (0, .62, .72), (1.9, .13, .11)), 4)]
    for x in (-1.75, -.55, .5, 1.75): ds.append((box(p, (x, .62, 0), (.11, .11, .8)), 4))
    for x in (-1.3, 1.3):
        w = q - np.array([x, .5, 1.0]); r = np.hypot(w[..., 0], w[..., 1]); a = np.arctan2(w[..., 1], w[..., 0]); a = (a + np.pi / 8) % (np.pi / 4) - np.pi / 8
        ds += [(np.maximum(np.abs(r - .43) - .07, np.abs(w[..., 2]) - .07), 4), (np.maximum(np.maximum(np.abs(r * np.sin(a)) - .04, r - .42), np.abs(w[..., 2]) - .04), 4), (np.maximum(r - .12, np.abs(w[..., 2]) - .12), 2), (np.maximum(np.abs(r - .505) - .012, np.abs(w[..., 2]) - .075), 2)]
    ds += [(rod(q, (-.35, .7, .7), (.45, 2.1, .62), .10), 4), (rod(q, (1.5, .7, .7), (.5, 2.1, .62), .09), 4), (rod(p, (.48, 2.12, -.8), (.48, 2.12, .8), .11), 4), (rod(p, (-.3, .72, -.8), (-.3, .72, .8), .17), 5), (rod(p, (-.3, .75, 0), (-1.95, 2.55, 0), .10), 4)]
    c = L2(p - np.array([-2.05, 2.72, 0]), axis=-1); cup = np.maximum(np.abs(c - .34) - .05, (p[..., 1] - 2.72) * .75 - (p[..., 0] + 2.05) * .66); ds += [(cup, 4), (c - .26, 10), (rod(p, (-1.0, 1.5, 0), (.48, 2.1, 0), .03), 5)]
    return pick(ds)


PAL = np.array([[.62, .30, .06], [.96, .93, .84], [.66, .48, .18], [.16, .09, .04], [.44, .29, .17], [.80, .70, .48], [.66, .16, .12], [.96, .62, .10], [.60, .70, .62], [.16, .85, .48], [.42, .41, .43]])
def tex(p, n, m):
    g = noise3(p, .35, 1) * .6 + noise3(p, .08, 2) * .4; a = PAL[m] * (.62 + .76 * g)[:, None]; wd = (m == 4)[:, None]; a = a * np.where(wd, (.7 + .6 * noise3(p * np.array([1, 7, 7]), .5, 4))[:, None], 1)
    st = ((m == 6) & (np.sin(p[:, 1] * 19) > .2))[:, None]; a = np.where(st, np.array([.82, .78, .68]) * (.7 + .5 * g)[:, None], a); k = n[:, 2] * -.7 + n[:, 1] * .5 - n[:, 0] * .45
    sh = np.isin(m, (0, 2, 3, 7, 8, 9))[:, None]; a = a + sh * (np.clip(k, 0, 1) ** 24)[:, None] * 1.1
    gl = np.isin(m, (7, 9))[:, None]; return a + gl * PAL[m] * (.5 + .7 * np.clip(.8 - p[:, 1:2] * .35, 0, 1))
SOL = {'mug': (mug, (.9, 1.9, -4.2), (.15, .8, 0), 32, 600), 'pack': (pack, (1.6, 2.6, -4.6), (0, .92, 0), 36, 700), 'socks': (socks, (.2, 1.2, -5.5), (.1, 1.1, 0), 34, 600), 'potion': (potion, (.5, 1.5, -5), (0, 1.02, 0), 32, 700), 'wand': (wand, (.3, .5, -6.5), (0, .25, 0), 40, 900), 'catapult': (catapult, (-2.2, 2.6, -7.2), (-.1, 1.35, 0), 36, 1000)}


def solid(k):
    sc, eye, tgt, fov, s = SOL[k]; r, m, _, _ = sdf_render(sc, eye, tgt, np.radians(fov), (-.55, .75, -.6), C(255, 244, 224) * 1.15, C(150, 160, 185) * .62, w=s, h=s, steps=90, far=14, tex=tex)
    a = np.asarray(Image.fromarray((m * 255).astype('u1')).filter(ImageFilter.GaussianBlur(.8))).astype('f4') / 255; a = np.clip(a * 2 - 1, 0, 1); return Image.fromarray((np.clip(np.dstack([r, a]), 0, 1) * 255).astype('u1'))


def sheet(k):
    """A worn paper with a drawing, curled at two ends."""
    w, h = 900, 620; n = np.asarray(Image.fromarray((fbm(1600, 900, 160, 5, 6) * 255).astype('u1')).crop((0, 0, w, h))).astype('f4') / 255; base = C(222, 196, 142) if k == 'map' else C(44, 78, 124); im = Image.fromarray((np.clip(base * (.72 + .5 * n[..., None]), 0, 1) * 255).astype('u1')).resize((w * 2, h * 2)); d = ImageDraw.Draw(im); ink = (70, 42, 22) if k == 'map' else (214, 228, 240); S = lambda *q: [(a * 2, b * 2) for a, b in q]; f = lambda s: ImageFont.truetype(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/fonts', FONT), s * 2)
    if k == 'map':
        rg = np.random.default_rng(4); t = np.linspace(0, 2 * np.pi, 90); rr = 1 + .10 * np.sin(3 * t + 1) + .07 * np.sin(5 * t) + .04 * np.sin(11 * t + 2); I = [(450 + 330 * a * np.cos(b), 320 + 215 * a * np.sin(b)) for a, b in zip(rr, t)]
        for e, c in ((26, (196, 170, 120)), (13, (180, 150, 100))): d.line(S(*[(450 + (x - 450) * (1 + e / 300), 320 + (y - 320) * (1 + e / 215)) for x, y in I], *I[:0]), fill=c, width=4)
        d.polygon(S(*I), fill=(206, 176, 116)); d.line(S(*I, I[0]), fill=ink, width=9)
        for x, y in ((250, 220), (290, 200), (330, 225), (370, 195), (410, 215), (300, 245), (350, 250)): d.line(S((x - 24, y + 24), (x, y - 20), (x + 24, y + 24)), fill=ink, width=7); d.line(S((x, y - 20), (x + 8, y + 18)), fill=ink, width=4)
        for i in range(16): x, y = 560 + rg.uniform(-70, 90), 400 + rg.uniform(-45, 50); d.ellipse(S((x - 9, y - 11), (x + 9, y + 7)), outline=ink, width=4); d.line(S((x, y + 7), (x, y + 15)), fill=ink, width=4)
        R = [(330, 300), (400, 360), (480, 330), (560, 250), (640, 240)]
        for (x0, y0), (x1, y1) in zip(R, R[1:]):
            for i in range(5): u, v = i / 5, i / 5 + .11; d.line(S((x0 + (x1 - x0) * u, y0 + (y1 - y0) * u), (x0 + (x1 - x0) * v, y0 + (y1 - y0) * v)), fill=(150, 30, 20), width=8)
        x, y = R[-1]; d.line(S((x - 20, y - 20), (x + 20, y + 20)), fill=(150, 30, 20), width=14); d.line(S((x + 20, y - 20), (x - 20, y + 20)), fill=(150, 30, 20), width=14); d.text((900, 70), 'ZE DIH', font=f(54), fill=ink, anchor='mm')
    else:
        for i in range(30, w, 45): d.line(S((i, 0), (i, h)), fill=(66, 102, 148), width=2)
        for i in range(20, h, 45): d.line(S((0, i), (w, i)), fill=(66, 102, 148), width=2)
        ln = lambda *q, wd=7: d.line(S(*q), fill=ink, width=wd); ci = lambda x, y, r, wd=7: d.ellipse(S((x - r, y - r), (x + r, y + r)), outline=ink, width=wd)
        ln((90, 430), (440, 430), (440, 400), (90, 400), (90, 430))
        for x in (150, 380): ci(x, 450, 46); ci(x, 450, 10); [ln((x, 450), (x + 46 * np.cos(a), 450 + 46 * np.sin(a)), wd=4) for a in np.arange(8) * np.pi / 4]
        ln((210, 400), (290, 230), (400, 400)); ln((250, 400), (100, 190), wd=12); ci(88, 172, 26); ln((60, 510), (460, 510), wd=3); ln((60, 500), (60, 520), wd=3); ln((460, 500), (460, 520), wd=3)
        ln((560, 470), (560, 260), (690, 170), (820, 260), (820, 470), (560, 470)); ln((660, 470), (660, 350), (720, 350), (720, 470)); ln((690, 170), (690, 90)); ln((690, 92), (750, 110), (690, 130)); [ln((x, 300), (x + 30, 300), (x + 30, 330), (x, 330), (x, 300), wd=4) for x in (600, 750)]; ln((560, 510), (820, 510), wd=3)
        d.text((520, 130), 'CATAPULT', font=f(38), fill=ink, anchor='mm'); d.text((1380, 1110), 'KNIGHTS', font=f(38), fill=ink, anchor='mm')
    a = np.asarray(im.resize((w, h), Image.LANCZOS)).astype('f4') / 255; yy, xx = np.mgrid[0:h, 0:w].astype('f4'); e = np.minimum.reduce([xx, w - xx, yy, h - yy]) + (n - .5) * 46; al = np.clip((e - 6) / 2.5, 0, 1); a = a * (.55 + .45 * np.clip(e / 60, 0, 1))[..., None]; u = xx / w
    a = a * (.84 + .22 * np.sin(u * 7 + .6) + .06 * np.sin(u * 19 + yy / 90))[..., None]; o = Image.fromarray((np.clip(np.dstack([a, al]), 0, 1) * 255).astype('u1')); q = np.zeros((h + 80, w, 4), 'u1'); s = np.asarray(o)
    for x in range(w): dy = int(40 + 26 * np.sin(x / w * 7 - .9)); q[dy:dy + h, x] = s[:, x]
    return Image.fromarray(q)


FONT = [f for f in sorted(os.listdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/fonts'))) if f.endswith('.ttf')][0]
if __name__ == '__main__':
    for k in sys.argv[2:] or [*SOL, 'map', 'plan']: im = solid(k) if k in SOL else sheet(k); im = im.crop(im.getbbox()); im.save('%s/prop_%s.png' % (OUT, k)); print(k, im.size)
