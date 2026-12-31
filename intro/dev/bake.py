"""Bakes the seven prologue panels (background + foreground layer each). Run: python3 bake.py <out dir> [panel numbers]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paint import *
OUT = sys.argv[1]; WANT = [int(a) for a in sys.argv[2:]] or [1, 2, 3, 4, 5, 6, 7]
N = 2048
R = np.random.default_rng(3)
KING = lambda anim, fr=0: hue(unit('hero_barbarian_king', anim, fr), .0, .61, .06, .8, .75)      # blue cape: the human colours
def ILL(d, fr=0, act='idle'):
    """ILLYOS from the game sheet. d: 0 east, 2 south, 4 west."""
    b = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../tools/src/units/illyos.'); j = json.load(open(b + 'json')); w, h = j['cell']; k = j['anims'][act]['row'] + d
    return strip(Image.open(b + 'png').convert('RGBA').crop((fr * w, k * h, fr * w + w, k * h + h)))


gy, gx = np.mgrid[0:N, 0:N].astype(np.float32)


def shade_land(L, alb, sunc, ambc, haze, dist, hpow=1., water=None, sky_img=None, t=0):
    """Colour of the traced land. alb: N x N x 3 albedo grid."""
    lam = L.at(L.lam * L.lit)[..., None]; ao = L.at(L.ao)[..., None]; c = L.at(alb) * (ambc * ao + sunc * lam)
    if water is not None:
        w = ss(.6, -.2, L.at(L.h) + .0)[..., None]; rip = noise(W, H, 3, 5) * .5 + noise(W, H, 9, 6) * .5
        yy = np.clip(2 * L.hor - np.arange(H)[:, None] + (rip - .5) * 26, 0, L.hor - 1).astype(int) * np.ones((1, W), int)
        refl = sky_img[yy, np.arange(W)[None]] if sky_img is not None else water
        c = c * (1 - w) + (water * .55 + refl * .5 + (rip[..., None] - .5) * .10) * w
    k = (1 - np.exp(-(L.D / dist) ** hpow))[..., None]
    return np.where(L.miss[..., None], 0, c * (1 - k) + haze * k), k[..., 0]


def lay(sky_img, L, land):
    m = blur(L.miss.astype(float), 1)[..., None]
    return sky_img * m + np.where(L.miss[..., None], sky_img, land) * (1 - m)


def smoke(B, x, y, h, w, col, a, seed, lean=.35, glow=None):
    yy, xx = np.mgrid[0:H, 0:W]; v = (y - yy) / h; ok = (v > 0) & (v < 1.0)
    cx = x + lean * h * np.clip(v, 0, 1) ** 1.4; ww = w * (.25 + 1.5 * np.clip(v, 0, 1) ** .8)
    n = fbm(W, H, w * 1.2, seed, 5); d = 1 - np.abs(xx - cx + (n - .5) * ww * 1.6) / ww + (n - .5) * 1.1
    al = np.where(ok, ss(0, .7, d) * (1 - np.clip(v, 0, 1)) ** .7 * ss(0, .04, v), 0) * a; c = col * (.6 + .8 * n[..., None])
    if glow is not None: c = c + glow * (np.exp(-np.clip(v, 0, 9) * 7))[..., None]
    B[:] = over(B, c, al)


def fire(B, x, y, s, seed=0, glow=.5):
    A_ = Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../fx/atlas.png')); f = seed % 20
    im = A_.crop((f % 10 * 96, 192 + f // 10 * 128, f % 10 * 96 + 96, 320 + f // 10 * 128)).resize((max(3, int(s * .85)), max(4, int(s))), Image.LANCZOS)
    q = np.asarray(im).astype(float) / 255; X, Y = int(x - im.width / 2), int(y - s); 
    yy, xx = np.mgrid[0:H, 0:W]; B += (C(255, 100, 26) * glow) * np.exp(-((xx - x) ** 2 + (yy - y + s * .4) ** 2) / (s * 1.5) ** 2)[..., None]
    x0, y0, x1, y1 = max(X, 0), max(Y, 0), min(X + im.width, W), min(Y + im.height, H)
    if x1 > x0 and y1 > y0:
        q = q[y0 - Y:y1 - Y, x0 - X:x1 - X]; B[y0:y1, x0:x1] = over(B[y0:y1, x0:x1], q[..., :3] * 1.25, q[..., 3])


# ---------------------------------------------------------------- the throne terrace (panels 1 and 3)
A0 = np.radians(24); RO = np.array([[np.cos(A0), 0, -np.sin(A0)], [0, 1, 0], [np.sin(A0), 0, np.cos(A0)]]); TP = np.array([-2.35, 0, .6])


def cached(name, f):
    """The ray marched parts take minutes: keep them between runs. The projection is rebuilt from the stored camera."""
    p = os.path.join(OUT, 'cache_%s.npz' % name)
    if not os.path.exists(p):
        r_, m, D, pr = f(); o = np.array(pr((0, 0, 0))); np.savez(p, r=r_.astype(np.float32), m=m, D=D.astype(np.float32))
    z = np.load(p); return z['r'].astype(float), z['m'], z['D'], CAMS[name[:-1]]


def cam(eye, target, fov):
    eye, target = np.array(eye, float), np.array(target, float); fw = target - eye; fw /= np.linalg.norm(fw); rt = np.cross(fw, [0, 1, 0]); rt /= np.linalg.norm(rt); up = np.cross(rt, fw); F = W / 2 / np.tan(fov / 2)
    def project(q): v = np.array(q, float) - eye; z = v @ fw; return W / 2 + v @ rt / z * F, H / 2 - v @ up / z * F, F / z
    return project


HUTCAM = ((-.3, 2.3, -8.4), (-.3, 1.35, 0), np.radians(60))
CAMS = {'hut': cam(*HUTCAM), 'terrace': cam((0, 2.75, -8.6), (0, 1.72, 0), np.radians(62)), 'camp': cam((0, 3.1, -9.2), (0, 1.35, 0), np.radians(56))}


def terrace(day):
    def scene(p):
        q = (p - TP) @ RO.T; ds = []
        ds.append((np.maximum(box(p, (0, -.5, 0), (9, .5, 4.6)), -9), 0))
        for i in range(4): ds.append((box(q, (0, .11 + .22 * i, .15 * i), (2.0 - .34 * i, .11, 1.9 - .34 * i), .02), 1))
        y = .88; z = .75
        ds.append((box(q, (0, y + .32, z), (.62, .32, .5), .03), 1)); ds.append((box(q, (0, y + .67, z - .05), (.5, .05, .46), .04), 2))
        b = box(q, (0, y + 1.35, z + .5), (.66, 1.35, .13), .03); g = (np.abs(q[..., 0]) * .8 + (q[..., 1] - (y + 2.95)) * .62); ds.append((np.maximum(b, g), 1))
        ds.append((np.maximum(box(q, (0, y + 1.45, z + .36), (.45, .95, .03), .02), (np.abs(q[..., 0]) * .8 + (q[..., 1] - (y + 2.62)) * .62)), 2))
        ax = np.stack([np.abs(q[..., 0]), q[..., 1], q[..., 2]], -1)
        ds.append((box(ax, (.66, y + .62, z), (.11, .62, .5), .03), 1)); ds.append((np.linalg.norm(ax - np.array([.66, y + 1.34, z - .42]), axis=-1) - .13, 3))
        ds.append((box(ax, (.70, y + 1.45, z + .5), (.09, 1.5, .16), .03), 1)); ds.append((np.linalg.norm(ax - np.array([.70, y + 3.05, z + .5]), axis=-1) - .15, 3))
        # balustrade
        zz = 4.2; ds.append((box(p, (0, 1.02, zz), (9, .09, .2), .02), 1)); ds.append((box(p, (0, .08, zz), (9, .08, .2), .02), 1))
        r = p.copy(); r[..., 0] = (p[..., 0] + 40.35) % .7 - .35; prof = .10 + .05 * np.sin(np.clip(p[..., 1], 0, 1) * 6.28 * 1.2)
        ds.append((np.maximum(np.hypot(r[..., 0], p[..., 2] - zz) - prof, np.abs(p[..., 1] - .52) - .5) * .8, 1))
        for cx in (-5.9, 5.2):
            ds.append((box(p, (cx, .3, zz - .1), (.5, .3, .5), .04), 1)); ds.append((cyl(p, (cx, 3, zz - .1), .34, 3.2), 1)); ds.append((box(p, (cx, 5.9, zz - .1), (.52, .2, .5), .04), 1))
        # banner on the right column and behind the throne
        for cx, cz in ((5.2, zz - .52), (-5.9, zz - .52)):
            wv = .05 * np.sin(p[..., 1] * 3 + cx) + .05 * np.sin(p[..., 0] * 9); s = p.copy(); s[..., 2] = s[..., 2] + wv
            bn = box(s, (cx, 3.9, cz), (.42, 1.45, .012)); tail = 2.55 + np.abs(p[..., 0] - cx) * .9 - p[..., 1]
            ds.append((np.maximum(bn, tail) * .7, 2 if day else 5)); ds.append((box(p, (cx, 5.38, cz), (.52, .05, .06), .02), 3))
        D = np.stack([d for d, _ in ds], -1); k = D.argmin(-1); return np.take_along_axis(D, k[..., None], -1)[..., 0], np.array([m for _, m in ds])[k]

    def tex(p, n, m):
        g = noise3(p, .5, 1) * .5 + noise3(p, .13, 2) * .3 + noise3(p, .04, 3) * .2; al = np.array([[.50, .47, .43], [.60, .57, .53], [.12, .20, .42], [.72, .52, .20], [.3, .2, .12], [.38, .07, .06]])[m] * (.62 + .76 * g)[:, None]
        fl = (m == 0) & (n[:, 1] > .5); u = p[:, 0] * .72 + p[:, 2] * .72; v = p[:, 0] * -.72 + p[:, 2] * .72; e = np.minimum(np.abs(u % 1.1 - .55), np.abs(v % 1.1 - .55)); e = .55 - np.maximum(np.abs(u % 1.1 - .55), np.abs(v % 1.1 - .55))
        t = np.random.default_rng(1).random(997)[(np.floor(u / 1.1).astype(int) * 31 + np.floor(v / 1.1).astype(int) * 57) % 997]
        al = np.where(fl[:, None], al * (.82 + .3 * t)[:, None] * (.5 + .5 * ss(.0, .035, e))[:, None], al)
        st = (m == 1) & (n[:, 1] < .5); by = p[:, 1] % .55; al = np.where(st[:, None], al * (.72 + .28 * ss(0, .03, np.minimum(by, .55 - by)))[:, None], al)
        return al
    if day: return sdf_render(scene, (0, 2.75, -8.6), (0, 1.72, 0), np.radians(62), (.75, .62, -.42), C(255, 214, 160) * 1.55, C(120, 138, 165) * 1.15, tex=tex)
    return sdf_render(scene, (0, 2.75, -8.6), (0, 1.72, 0), np.radians(62), (.35, .45, .75), C(255, 120, 50) * 1.0, C(66, 70, 96) * 1.0, points=[((2.5, 1.6, 6.5), C(255, 110, 40) * 2.2, 3.), ((-4.6, 1.2, -1.8), C(255, 120, 45) * 1.3, 1.6)], tex=tex)


HOR = int(H / 2 - (W / 2 / np.tan(np.radians(31))) * (1.03 / 8.6)); FOC = W / 2 / np.tan(np.radians(31))


def isle(seed=21):
    """A bay with a plain on the left and in the middle, mountains at the back."""
    n = fbm(N, N, 420, seed, 9); r = fbm(N, N, 520, seed + 40, 9, True, .52)
    d = gy; sea = ss(420, 180, np.abs(gx - 1400 - (d - 300) * .30 + (n - .5) * 420)) * ss(1500, 1000, d)
    h = 5 + (n - .42) * 60 * ss(200, 800, d) + (n - .5) * 10; h += r ** 1.35 * 430 * ss(1080, 1750, d + (n - .5) * 300) + r * 90 * ss(500, 100, gx) * ss(300, 700, d)
    return h * (1 - sea) - 6 * sea - 5 * ss(.0, 1, sea), n, r


def panel13(day):
    h, n, r = isle(); cam = (1024, 0, 74)
    L = Land(h, cam, HOR, FOC, (.8, -.25, .42) if day else (.3, .9, .4), near=40).trace()
    f = fbm(N, N, 90, 8, 5); pat = noise(N, N, 34, 9); dry = ss(.45, .62, pat) * ss(8, 3, L.slope * 100)
    G = C(98, 112, 62)[None, None] * (1 - dry[..., None]) + C(176, 150, 84) * dry[..., None]; G = G * (.6 + .8 * f[..., None])
    wood = ss(.52, .60, fbm(N, N, 70, 14, 5)) * ss(760, 300, np.abs(gy - 700)); G = over(G, C(46, 62, 38) * (.5 + f[..., None]), wood * .9)
    rock = ss(.10, .30, L.slope); G = over(G, C(128, 118, 106) * (.55 + .9 * f[..., None]), rock); snow = ss(150, 230, h + (f - .5) * 130) * ss(.62, .3, L.slope); G = over(G, C(236, 238, 242), snow)
    G = over(G, C(196, 180, 146), ss(3.2, .8, h))
    if day:
        S = sky(C(104, 134, 164), C(166, 180, 186), C(238, 214, 176), HOR, 31, (C(150, 146, 150), C(255, 238, 212)), (1330, HOR - 95, C(255, 214, 150) * .8, 330), .85)
        c, k = shade_land(L, G, C(255, 214, 158) * 1.35, C(120, 134, 150) * .62, C(196, 200, 204), 2300, 1.3, C(96, 128, 142), S)
    else:
        S = sky(C(14, 16, 28), C(44, 32, 38), C(150, 62, 30), HOR, 77, (C(24, 20, 26), C(128, 60, 38)), None, .95)
        c, k = shade_land(L, G, C(255, 120, 60) * .30, C(54, 58, 82) * .62, C(92, 46, 38), 1700, 1.2, C(28, 26, 38), S)
    B = lay(S, L, c); hz = C(196, 200, 204) if day else C(108, 52, 38)
    li, am = (C(255, 226, 184) * 1.1, C(110, 118, 140)) if day else (C(210, 100, 56) * .7, C(40, 38, 56))
    # the town on the plain
    T = [pic(HB + q) for q in ('house_halftimber_front_b.png', 'house_halftimber_front_c.png', 'house_halftimber_gable.png', 'house_halftimber_front_a.png', 'farmhouse.png')]
    rg = np.random.default_rng(12); P = []
    for i in range(110):
        a = rg.random() * 6.28; q = rg.random() ** .6; x, y = 905 + np.cos(a) * 230 * q, 760 + np.sin(a) * 200 * q
        if h[int(y), int(x)] > 2.5 and all(np.hypot(x - u, (y - v) * 1.2) > 25 for u, v, _ in P): P.append((x, y, rg.integers(0, 5)))
    P += [(925, 800, 9), (1060, 640, 8)]
    trees = [(rg.uniform(520, 1500), rg.uniform(420, 1300), -1) for _ in range(420)]
    P += [t for t in trees if h[int(t[1]), int(t[0])] > 3 and np.hypot(t[0] - 905, t[1] - 760) > 190]
    fires = []
    tr = [pic(HB + 'tree_08.png'), pic(HB + 'tree_14.png')]
    for x, y, k_ in sorted(P, key=lambda q: -q[1]):
        px, py, s, z = L.proj(x, y); hk = 1 - np.exp(-(z / 2300) ** 1.3)
        if not (-60 < px < W + 60): continue
        if k_ == 9: stage(B, thaw(pic(GB + 'humanhall.png', False), (.34, .38, .48)), px, py, 120 * s, li, am, 1, hz, hk, .5, None)
        elif k_ == 8: stage(B, pic(HB + 'windmill.png'), px, py, 44 * s, li, am, 1, hz, hk, .5, None)
        elif k_ < 0: stage(B, tr[int(x) % 2], px, py, 17 * s, li * .9, am * .8, 1, hz, hk, .4, None)
        else: stage(B, T[k_], px, py, 31 * s, li, am, 1, hz, hk, .5, None)
        if not day and k_ >= 0 and (rg.random() < .42 or k_ == 9): fires.append((px, py - 10 * s * (4 if k_ == 9 else 1), (56 if k_ == 9 else rg.uniform(20, 38)) * s, z))
    for i, (px, py, s, z) in enumerate(fires): fire(B, px, py, s, i * 7, .11)
    if not day:
        for i, (px, py, s, z) in enumerate(fires[::5]): smoke(B, px, py - s * .6, 330, 34 + s * .5, C(38, 32, 34), .6, 60 + i, .5, C(150, 60, 20) * .8)
    F, m, D, pr = cached('terrace%d' % day, lambda: terrace(day)); a = blur(m.astype(float), 1); ytop = 300
    if day:
        x, y, s = pr(TP + np.array([0, .88, -.35]) @ RO); stage(F, KING('idle_s', 0), x, y + 8, 1.66 * s, C(255, 228, 190) * 1.25, C(130, 134, 156), -.8, rim=C(255, 210, 150) * .5, A=a)
        for i, (u, z, d) in enumerate(((3.3, 2.0, 'idle_se'), (4.4, 1.2, 'idle_e'), (-5.3, 1.6, 'idle_sw'))):
            x, y, s = pr((u, 0, z)); stage(F, unit('knight_blue', d, 0, '_blue.png'), x, y, 1.6 * s, C(255, 228, 190) * 1.2, C(124, 130, 154), -.8, rim=C(255, 210, 150) * .4, A=a)
        x, y, s = pr((1.5, 0, .6)); stage(F, unit('healer_monk', 'talk_e', 2), x, y, 1.5 * s, C(255, 228, 190) * 1.2, C(124, 130, 154), -.8, rim=C(255, 210, 150) * .4, A=a)
    else:
        lo, ao = C(255, 134, 70) * .95, C(58, 58, 84)
        for d, an, fr, u, z, hh, sd in (('orc', 'idle_se', 2, 3.9, 3.0, 1.75, .8), ('orc', 'attack_melee_e', 5, 2.6, 1.9, 1.8, .8), ('orc', 'idle_e', 0, 4.9, 1.3, 1.75, .8), ('orc', 'talk_sw', 3, -5.2, 1.4, 1.75, -.8)):
            x, y, s = pr((u, 0, z)); stage(F, unit(d, an, fr), x, y, hh * s, lo, ao, sd, rim=C(255, 130, 50) * .8, A=a, sat=.6)
        x, y, s = pr(TP + np.array([0, .88, -.35]) @ RO); stage(F, unit('ogre', 'look_se', 3), x, y + 10, 2.15 * s, lo, ao, .9, rim=C(255, 130, 50) * .8, A=a, sat=.45)
        x, y, s = pr((.35, 0, -.9)); stage(F, KING('death_e', 8), x, y + 26, .95 * s, lo * 1.1, ao * 1.2, .9, rim=C(255, 130, 50) * .6, A=a, sat=.7)
    t = C(255, 214, 160) if day else C(120, 40, 24)
    b, _ = finish(B, 1, 2, t, lev=(.03, .95, 1.0)); f, a = finish(F, 2, 2, t, a); return b, f, a


# ---------------------------------------------------------------- 2: the landing
def ship(B, x, y, s, c, sail, hz, hk, flip=1):
    """Longship silhouette with a square sail, drawn at 3x and reduced."""
    from PIL import ImageDraw
    k = 3; w = int(150 * s * k); im = Image.new('RGBA', (w, int(150 * s * k))); d = ImageDraw.Draw(im); q = lambda *p: [(a * s * k, b * s * k) for a, b in p]
    hull = [(8 + i * 134 / 24, 128 - 0 * i) for i in range(25)]; top = [(4 + i * 142 / 30, 108 + 11 * np.sin(np.pi * i / 30) - 34 * max(0, abs(i / 15 - 1) - .72) ** 1.2 * 3) for i in range(31)]
    bot = [(12 + i * 126 / 30, 118 + 18 * np.sin(np.pi * i / 30) ** .6) for i in range(31)]
    col = lambda v: tuple(int(255 * min(1, z)) for z in v) + (255,)
    d.line(q((75, 112), (75, 14)), fill=col(c * 1.1), width=int(3.2 * s * k)); d.line(q((36, 24), (114, 24)), fill=col(c * 1.1), width=int(2.6 * s * k))
    d.line(q((75, 14), (8, 92)), fill=col(c), width=max(1, int(.7 * s * k))); d.line(q((75, 14), (142, 92)), fill=col(c), width=max(1, int(.7 * s * k))); L_ = [(34, 25), (116, 25)]; belly = [(116 + 7 * np.sin(np.pi * i / 10), 25 + 70 * i / 10) for i in range(11)] + [(75 + 41 * np.cos(np.pi * i / 12), 95 + 7 * np.sin(np.pi * i / 12)) for i in range(13)] + [(34 - 5 * np.sin(np.pi * i / 10), 95 - 70 * i / 10) for i in range(11)]
    d.polygon(q(*L_, *belly), fill=col(sail))
    for i in range(1, 5): d.line(q((38 + i * 15, 26), (37 + i * 15.4, 97)), fill=col(sail * .82), width=int(2 * s * k))
    d.polygon(q((60, 40), (66, 40), (62, 74), (56, 74)), fill=col(sail * .3)); d.polygon(q((73, 40), (79, 40), (77, 74), (71, 74)), fill=col(sail * .3)); d.polygon(q((86, 40), (92, 40), (92, 74), (86, 74)), fill=col(sail * .3))
    d.polygon(q(*top, *bot[::-1]), fill=col(c)); d.line(q(*top), fill=col(c * 1.9), width=int(2.4 * s * k))
    for i in range(4, 27, 2): X, Y = top[i]; d.ellipse([(X - 4.4) * s * k, (Y - 1) * s * k, (X + 4.4) * s * k, (Y + 8) * s * k], fill=col(c * (2.1 if i % 4 else 1.4)))
    im = im.resize((w // k, im.height // k), Image.LANCZOS)
    stage(B, im if flip > 0 else im.transpose(0), x, y, im.height, C(255, 255, 255) * .8, C(255, 255, 255) * .5, .6, hz, hk, 1, None, None)


def saucer(B, x, y, s, beam):
    yy, xx = np.mgrid[0:H, 0:W]; u, v = (xx - x) / s, (yy - y) / s
    b = ss(0, .05, v) * ss(beam, beam * .3, v) * ss(1, .2, np.abs(u) / (.30 + np.clip(v, 0, 9) * .32)); B[:] = B + (C(150, 230, 190) * .55 * b[..., None]) * (.7 + .3 * noise(W, H, 40, 3)[..., None])
    dm = np.hypot(u / .42, (v + .12) / .34); B[:] = over(B, C(96, 150, 140) * (1.1 - .5 * dm[..., None] - .5 * u[..., None]), ss(1, .93, dm) * (v < 0))
    e = np.hypot(u, v / .21); sh = np.clip(.62 - v * 2.6 - u * .15, .12, 1.2); n = noise(W, H, 14, 8); ring = .85 + .15 * np.sin(np.arctan2(v / .21, u) * 26)
    B[:] = over(B, C(112, 110, 128)[None, None] * (sh * ring * (.75 + .5 * n))[..., None], ss(1, .97, e)); 
    for i in range(9):
        t = np.pi * (i + .5) / 9; lx, ly = x + np.cos(t) * s * .82, y + np.sin(t) * s * .21 * .74; B[:] = B + C(170, 255, 210) * (np.exp(-((xx - lx) ** 2 + (yy - ly) ** 2) / (s * .035) ** 2) * 1.1 + np.exp(-((xx - lx) ** 2 + (yy - ly) ** 2) / (s * .11) ** 2) * .25)[..., None]


def panel2():
    hor = 330; n = fbm(N, N, 380, 91, 9); r = fbm(N, N, 420, 140, 9, True)
    shore = 262 + (n - .5) * 200 + (gx - 1024) * -.12; h = np.where(gy < shore, (shore - gy) * .016, (shore - gy) * .10); h = np.clip(h, -8, 14) + (n - .5) * 2 * ss(6, -3, gy - shore)
    h += r ** 1.4 * 330 * ss(250, 620, np.abs(gx - 1050) - (gy - 900) * .12) * ss(520, 1000, gy) + r * 60 * ss(260, 520, np.abs(gx - 1024) - 40) * ss(300, 90, gy)
    L = Land(h, (1024, 0, 26), hor, 1250, (-.5, .8, .34), near=22).trace(); f = fbm(N, N, 26, 5, 5)
    G = C(120, 104, 88) * (.55 + .9 * f[..., None]); G = over(G, C(70, 66, 66) * (.4 + 1.1 * f[..., None]), ss(.08, .25, L.slope)); G = over(G, G * .6, ss(2.2, .2, h))
    S = sky(C(30, 36, 50), C(76, 72, 80), C(206, 120, 72), hor, 57, (C(34, 34, 44), C(190, 116, 84)), (520, hor - 26, C(255, 150, 80) * .75, 300), .97)
    hzc = C(176, 112, 80); c, k = shade_land(L, G, C(255, 156, 96) * 1.15, C(84, 84, 108) * .9, hzc, 1500, 1.4, C(58, 62, 78), S); B = lay(S, L, c)
    rg = np.random.default_rng(5)
    for x, y, s in ((1010, 1500, 1), (760, 1250, 1), (1230, 1100, 1), (890, 800, 1), (1125, 700, 1), (640, 660, 1), (800, 470, 1), (1010, 430, 1), (1190, 460, 1), (905, 318, 1)):
        px, py, sc, z = L.proj(x, y); py = hor + 26 / z * 1250; ship(B, px, py + 7 * sc, sc * 74 / 150, C(44, 32, 28), C(120, 40, 32) if (x // 10) % 3 else C(136, 116, 92), hzc, 1 - np.exp(-(z / 1500) ** 1.4), 1 if x % 20 else -1)
    saucer(B, 1235, 165, 165, 1.75); saucer(B, 1010, 100, 48, .0001); saucer(B, 1490, 92, 34, .0001)
    li, am = C(255, 178, 126) * .8, C(66, 66, 92); rim = C(255, 160, 96) * 1.
    Q = []
    X = lambda px, z: 1024 + (px - 800) / 1250 * z
    for i in range(34):                                                     # orcs on the left, cyborgs in the middle, aliens under the beam
        y = 84 + 120 * (i / 33) ** 1.2; Q.append(('orc', ('walk_se', 'walk_s', 'run_se')[i % 3], int(rg.integers(0, 8)), X(330 + rg.uniform(-190, 190) - (y - 84) * .3, y), y + rg.uniform(-3, 3), 9.6))
    for i in range(20): y = 100 + (i // 4) * 20; Q.append(('cyborg_superclone', '', i, X(745, 100) + (i % 4 - 1.5) * 9.5, y, 11))
    for i in range(15): y = 92 + 100 * (i / 14); Q.append((('alien_crocy', 'alien_swampthing', 'alien_crocy')[i % 3], ('walk_s', 'walk_sw')[i % 2], int(rg.integers(0, 8)), X(1225 + rg.uniform(-140, 140), y), y, 10.2))
    F = np.zeros((H, W, 3)); a = np.zeros((H, W)); Qf = []
    for d, an, fr, x, y, hh in sorted(Q, key=lambda q: -q[4]):
        px, py, s, z = L.proj(x, y)
        im = unit(d, an, fr, 'armored' if 'cyb' in d else None) if 'cyb' not in d else None
        if im is None: im = CYB(fr)
        stage(B, im, px, py, hh * s, li, am, -1, hzc, (1 - np.exp(-(z / 1500) ** 1.4)), .42, rim, (.75, .18, .5))
    for i, (x, y) in enumerate(((X(60, 215), 215), (X(1500, 235), 235))):
        px, py, s, z = L.proj(x, y); fire(B, px, py, 15 * s, i * 6); smoke(B, px, py - 9 * s, 300, 40, C(46, 40, 44), .75, 90 + i, .45, C(180, 80, 30) * .5)
    # dark rocks in front, on the shore side
    yy, xx = np.mgrid[0:H, 0:W]; e = fbm(W, H, 260, 71, 7); top = H - 40 - 330 * ss(330, -60, xx) ** 1.5 - 380 * ss(1340, 1660, xx) ** 1.5 + (e - .5) * 160
    a = ss(-2, 2, yy - top); g = np.gradient(blur(fbm(W, H, 120, 72, 7, True), 1)); v = np.clip(.4 + g[0] * 9 - g[1] * 5, 0, 1); F = (C(20, 20, 28) + C(74, 58, 56) * (v * ss(260, 0, yy - top))[..., None]) + rim[None, None] * (np.exp(-((yy - top) / 5) ** 2) * ss(900, 300, xx) * .35)[..., None]
    t = C(190, 90, 50); b, _ = finish(B, 3, 2, t, lev=(.05, .88, 1.05)); f_, a = finish(F, 4, 3, t, a); return b, f_, a


def CYB(i):
    p = U + 'cyborg_superclone/sclone_armored.png'; j = json.load(open(p[:-3] + 'json'))['animations']; f = j[CYROW]['frames'][i % 4]
    return strip(Image.open(p).convert('RGBA').crop((f['x'], f['y'], f['x'] + f['w'], f['y'] + f['h'])))


CYROW = 'stance_row7'


def peaks(seed, scale=1., lo=700, sharp=1.35):
    """Snow mountains filling the back of the grid."""
    n = fbm(N, N, 360, seed, 9); r = fbm(N, N, 560, seed + 40, 10, True, .5); return n, r


def snowland(L, h, f, snow_lo=.60):
    G = C(214, 222, 236)[None, None] * (.86 + .2 * f[..., None]); rk = C(74, 74, 84)[None, None] * (.45 + 1.0 * f[..., None])
    return over(G, rk, ss(snow_lo - .12, snow_lo + .06, L.slope + (f - .5) * .30))


# ---------------------------------------------------------------- 4: into the mountains
def panel4():
    hor = 400; n, r = peaks(301); z = gy
    h = 6 + (n - .5) * 50 + r ** 1.2 * 520 * ss(420, 1350, z + (n - .5) * 420) * (1 - .62 * np.exp(-((gx - 1090) / 170) ** 2)) + r * 60 * ss(400, 800, z)
    L = Land(h, (1024, 0, 104), hor, 1180, (-.75, .15, .55), near=120).trace(); f = fbm(N, N, 40, 3, 6); G = snowland(L, h, f)
    S = sky(C(52, 66, 92), C(112, 130, 156), C(188, 196, 208), hor + 40, 412, (C(76, 88, 112), C(196, 202, 214)), (420, 150, C(255, 236, 206) * .22, 420), .95)
    hz = C(158, 172, 196); c, k = shade_land(L, G, C(255, 236, 214) * .92, C(92, 114, 156) * .74, hz, 1500, 1.35); B = lay(S, L, c)
    yy, xx = np.mgrid[0:H, 0:W]
    for i, (yb, hh) in enumerate(((430, 60), (560, 90))): B = over(B, C(176, 190, 212), fbm(W, H, 300, 500 + i, 6) ** 1.5 * np.exp(-((yy - yb) / hh) ** 2) * .85)
    # the ridge he climbs: rises to the right, hollow in the middle
    e = fbm(W, H, 420, 611, 7); top = 690 - 190 * ss(200, 1500, xx) - 120 * ss(330, -80, xx) + (e[450][None] - .5) * 90 + (fbm(W, H, 40, 615, 4)[450][None] - .5) * 9
    a = ss(-1.5, 1.5, yy - top); d = np.clip(yy - top, 0, None); lump = fbm(W, H, 170, 612, 7); lump = lump * .7 + .3 * bil(fbm(W, H * 2, 60, 613, 5), xx.astype(float), np.clip(d * 1.8, 0, H * 2 - 2)); g = np.gradient(blur(lump, 2))
    v = np.clip(.50 - g[1] * 26 - g[0] * 15, 0, 1) * (1 - .42 * ss(0, 340, d)); F = C(74, 92, 130) * (1 - v[..., None]) + C(236, 236, 240) * v[..., None]; F += C(255, 244, 226)[None, None] * (np.exp(-(d / 7) ** 1.) * .20)[..., None]
    li, am, rim = C(255, 240, 222) * 1.0, C(96, 112, 146), C(255, 246, 232) * .7; T = lambda x: float(top[0, int(np.clip(x, 0, W - 1))])
    for nme, x, dy, hh in (('pine_a', 1330, 8, 190), ('pine_c', 1410, 16, 150), ('pine_d', 1500, 12, 235), ('pine_b', 1590, 26, 200), ('pine_a', 60, 30, 230), ('pine_b', 150, 34, 165), ('bare_c', 1235, 14, 120)):
        stage(F, decor(nme), x, T(x) + dy, hh, li, am, -.7, hz, .12, .7, None, (.6, .16, .5), A=a)
    # footprints, then DYSON leaning into the climb
    for i in range(46):
        t = i / 45; x = 300 + 412 * t; y = T(x) + 52 - 37 * t + (5 if i % 2 else -4) * (1.3 - t); w = 8.5 - 3.8 * t; q = np.exp(-((xx - x) / w) ** 2 - ((yy - y) / (w * .42)) ** 2); F = F * (1 - .55 * q[..., None]) + C(70, 88, 128) * .55 * q[..., None]
    stage(F, KING('walk_e', 2), 735, T(735) + 13, 128, li, am, -.8, None, 0, .72, rim, (.8, .20, .55), A=a)
    t = C(150, 170, 205); b, _ = finish(B, 5, 2, t, lev=(.06, .92, 1.05)); f_, a = finish(F, 6, 2, t, a); return b, f_, a


# ---------------------------------------------------------------- 5: ten humans at the fire
FIRE = (0, 0, .9)


def camp():
    rg = np.random.default_rng(8); stones = [(np.cos(t) * .62, np.sin(t) * .62 + FIRE[2], .10 + .05 * rg.random()) for t in np.linspace(0, 6.28, 12)[:-1]]

    def scene(p):
        fl = p[..., 1] + .10 - .16 * noise3(p * np.array([1, 0, 1]), 1.7, 5) - .05 * noise3(p * np.array([1, 0, 1]), .45, 6) + .10 * np.exp(-((p[..., 0]) ** 2 + (p[..., 2] - FIRE[2]) ** 2) / .7); ds = [(fl * .8, 0)]
        for x, z, r in stones: ds.append((np.linalg.norm((p - np.array([x, .03, z])) * np.array([1, 1.25, 1]), axis=-1) * .85 - r, 1))
        for i in range(4):
            t = i * .8 + .3; dr = np.array([np.cos(t), .30, np.sin(t)]); dr /= np.linalg.norm(dr); q = p - np.array([0, .13, FIRE[2]]); u = np.clip(q @ dr, -.42, .42); ds.append((np.linalg.norm(q - u[..., None] * dr, axis=-1) - .065, 2))
        for (x, z, t, l) in ((-2.6, .1, 1.25, .75), (2.5, -.1, -1.2, .75)):
            dr = np.array([np.cos(t), 0, np.sin(t)]); q = p - np.array([x, .19, z]); u = np.clip(q @ dr, -l, l); ds.append((np.linalg.norm(q - u[..., None] * dr, axis=-1) - .2, 2))
        D = np.stack([d for d, _ in ds], -1); k = D.argmin(-1); return np.take_along_axis(D, k[..., None], -1)[..., 0], np.array([m for _, m in ds])[k]

    def tex(p, n, m):
        g = noise3(p, .3, 1) * .6 + noise3(p, .07, 2) * .4; al = np.array([[.80, .83, .90], [.34, .33, .34], [.34, .22, .14]])[m] * (.7 + .6 * g)[:, None]
        d = np.hypot(p[:, 0], p[:, 2] - FIRE[2]) + (g - .5) * .9; mud = (m == 0) * ss(1.35, .75, d); al = al * (1 - mud[:, None]) + np.array([.16, .12, .10]) * mud[:, None]
        return al * np.where((m == 2) & (n[:, 1] > .75), 1.9, 1)[:, None]
    return sdf_render(scene, (0, 3.1, -9.2), (0, 1.35, 0), np.radians(56), (.5, .7, -.3), C(120, 150, 215) * .24, C(56, 74, 124) * .62, points=[((0, .75, FIRE[2]), C(255, 138, 56) * 4.6, 1.75)], far=26, tex=tex)


def panel5():
    hor = 330; n, r = peaks(733); h = 4 + (n - .5) * 24 + r ** 1.25 * 560 * ss(420, 1150, gy + (n - .5) * 420) * (1 - .4 * np.exp(-((gx - 960) / 200) ** 2)) + r * 40
    L = Land(h, (1024, 0, 60), hor, 1300, (.6, -.2, .5), near=40).trace(); f = fbm(N, N, 40, 3, 6); G = snowland(L, h, f)
    S = sky(C(10, 15, 32), C(24, 36, 66), C(62, 78, 112), hor, 90, (C(18, 24, 44), C(66, 80, 112)), None, .8); rg = np.random.default_rng(2)
    for _ in range(260): x, y = rg.integers(2, W - 2), rg.integers(2, 330); S[y:y + 2, x:x + 2] += rg.random() ** 3 * .8
    hz = C(48, 62, 96); c, k = shade_land(L, G, C(150, 180, 235) * .52, C(50, 68, 116) * .52, hz, 1300, 1.3); B = lay(S, L, c)
    mv = C(120, 146, 200) * .34; nb = C(26, 34, 58)
    for x, y, hh, k_ in sorted(((rg.uniform(-30, W + 30), rg.uniform(418, 486), 0, i) for i in range(64)), key=lambda q: q[1]):
        if abs(x - 800) < 210 and rg.random() < .75: continue
        stage(B, decor(('pine_a', 'pine_b', 'pine_c', 'pine_d')[k_ % 4]), x, y, 120 + (y - 418) * 1.7 + rg.uniform(-18, 18), mv, nb, .5, hz, .45 - (y - 418) / 240, .5, None, None)
    F, m, D, pr = cached('camp1', camp); a = np.ones((H, W)); edge = 470 + (fbm(W, H, 200, 21, 5)[300] - .5) * 36; yy, xx = np.mgrid[0:H, 0:W]; a = np.minimum(blur(m.astype(float), 1), ss(-2, 3, yy - edge[None]))
    fx_, fy_, fs = pr((0, .1, FIRE[2])); warm, cool = C(255, 158, 82) * 1.35, C(46, 58, 96); rim = C(255, 170, 90) * .8
    P = [('KING', 'talk_s', 1, 0, 2.75, 1.92)] + [(('swordsman', 'swordsman_shield')[i % 2], ('idle_sw' if x > 0 else 'idle_se') if z > .5 else ('idle_nw' if x > 0 else 'idle_ne'), 0, x, z, 1.62 + .04 * (i % 3))
        for i, (x, z) in enumerate(((1.25, 2.75), (-1.25, 2.75), (2.3, 2.45), (-2.3, 2.45), (3.2, 1.75), (-3.2, 1.75), (3.95, .75), (-3.95, .75), (4.1, -.45), (-4.1, -.45), (3.3, -1.45), (-3.3, -1.45)))]
    for d, an, fr, x, z, hh in sorted(P, key=lambda q: -q[4]):
        px, py, s = pr((x, 0, z)); im = KING(an, fr) if d == 'KING' else unit(d, an, fr, '_blue' if d == 'soldier' else None); dist = np.hypot(x, z - FIRE[2]); li = warm * (1.12 / (1 + (dist / 4.2) ** 2)); front = z < FIRE[2]
        stage(F, im, px, py + 4, hh * s, li * (.75 if front else 1), cool, float(np.clip(x / 2.2, -1, 1)), None, 0, .7, rim * (1.1 if front else .6), (.72, float(-(x) * -.10 * (-1)), .45) if front else (.6, 0, .12), A=a)
    fire(F, fx_, fy_ + 6, 128, 4, .30); fire(F, fx_ - 24, fy_ + 9, 84, 11, .0); fire(F, fx_ + 26, fy_ + 9, 92, 16, .0)
    # the mouth of the cave: rock around the picture, lit by the fire from inside, with ice hanging from the edge
    e = fbm(W, H, 260, 811, 7); e2 = fbm(W, H, 60, 812, 5); rad = np.hypot((xx - 800) / 760, (yy - 560) / np.where(yy < 560, 500, 900)); q = rad + (e - .5) * .34 + (e2 - .5) * .10
    tooth = np.abs(((xx + 40 * e[60][None]) / 46) % 1 - .5) * 2; ice = ss(.0, .9, tooth) * (.03 + .10 * noise(W, 1, 70, 813)[0][None]) * (yy < 420) * ss(700, 500, np.abs(xx - 800)); q = q + 0 * ice
    ca = ss(.955, .975, q); gr = np.gradient(blur(e * .7 + e2 * .3, 1)); v = np.clip(.42 + gr[0] * 26 * np.sign(560 - yy) - gr[1] * 26 * np.sign(xx - 800), 0, 1); near = np.exp(-((q - .96) / .16).clip(0) ** 1.3)
    rock = C(16, 18, 28) * (1 - v[..., None]) + C(66, 64, 78) * v[..., None]; rock = rock * (.35 + .65 * near[..., None]) + C(255, 146, 70) * (v ** 1.4 * near * np.exp(-((yy - 620) / 520) ** 2) * .46)[..., None]
    ie = ss(.955 - .0, .975, q + ice) * (1 - ca); icec = C(120, 150, 200) * .55 + C(255, 176, 110) * .25 * tooth[..., None]
    F = over(F, icec, ie * .9); a = np.maximum(a, ie * .9); F = over(F, rock, ca); a = np.maximum(a, ca)
    t = C(60, 60, 90); b, _ = finish(B, 7, 2, t); f_, a = finish(F, 8, 2, t, a); return b, f_, a


# ---------------------------------------------------------------- 6: ILLYOS on the way
def hut():
    """A house that was nearly finished before the bottle was: walls of logs, half a roof, a ladder."""
    def scene(p):
        fl = p[..., 1] + .06 - .14 * noise3(p * np.array([1, 0, 1]), 1.6, 5); ds = [(fl * .85, 0)]
        q = p - np.array([1.9, 0, 1.6]); y = q[..., 1]; k = np.round(np.clip((y - .13) / .26, 0, 7)); yy = y - .13 - k * .26
        for sx in (-1, 1): ds.append((np.maximum(np.hypot(q[..., 0] - sx * 1.35, yy) - .135, np.abs(q[..., 2]) - 1.35) * .9, 1))
        for sz in (-1, 1):
            w = np.maximum(np.hypot(q[..., 2] - sz * 1.15, yy) - .135, np.abs(q[..., 0]) - 1.6)
            if sz < 0: w = np.maximum(w, -np.maximum(np.abs(q[..., 0] + .15) - .42, y - 1.55))
            ds.append((w * .9, 1))
        for sx in (-1, 1):                                                  # rafters all along, boards only on the back half
            t = np.arctan2(1.15, 1.6); a_ = np.array([sx * np.cos(t), -np.sin(t)]); v = q[..., :2] - np.array([0, 3.35]); u = v @ a_; d = v @ np.array([sx * np.sin(t), np.cos(t)])
            zz = q[..., 2] - np.clip(np.round(q[..., 2] / .62), -2, 2) * .62
            ds.append((np.maximum(np.maximum(np.abs(d) - .06, np.abs(zz) - .06), np.abs(u - .98) - 1.02) * .9, 2))
            uu = u - np.round(u / .24) * .24
            ds.append((np.maximum(np.maximum(np.abs(d - .10 - .12 * uu) - .035, np.abs(u - 1.0) - 1.05), np.abs(q[..., 2] - (.80 if sx > 0 else .45)) - (.65 if sx > 0 else 1.0)) * .8, 3))
        ld = p - np.array([.10, 0, -.25]); an = .28; ly = ld[..., 1] * np.cos(an) - ld[..., 0] * -np.sin(an); lx = ld[..., 0] * np.cos(an) - ld[..., 1] * np.sin(an)
        for sz in (-.2, .2): ds.append((np.maximum(np.hypot(lx, ld[..., 2] - sz) - .04, np.abs(ly - 1.3) - 1.35) * .9, 2))
        rg = ly - np.clip(np.round(ly / .34), 0, 7) * .34; ds.append((np.maximum(np.hypot(lx, rg) - .03, np.abs(ld[..., 2]) - .2) * .9, 2))
        for i, (x, z) in enumerate(((-.62, -1.35), (-.86, -1.05), (.62, -1.75), (.9, -1.45), (.35, -1.25), (-3.05, -1.7))):          # empty bottles
            b = p - np.array([x, .10, z]); b = b[..., [1, 0, 2]] if i % 2 else b; ds.append((np.minimum(cyl(b, (0, .07, 0), .06, .12), cyl(b, (0, .25, 0), .022, .08)) - .01, 4))
        for i in range(5): b = p - np.array([3.95 + (i % 3) * .27 + (i // 3) * .13, .12 + (i // 3) * .22, -.9]); ds.append((np.maximum(np.hypot(b[..., 0], b[..., 1]) - .13, np.abs(b[..., 2]) - .85) * .9, 1))
        D = np.stack([d for d, _ in ds], -1); m = D.argmin(-1); return np.take_along_axis(D, m[..., None], -1)[..., 0], np.array([q_ for _, q_ in ds])[m]

    def tex(p, n, m):
        g = noise3(p, .3, 1) * .6 + noise3(p, .07, 2) * .4; w = noise3(p * np.array([1, 6, 6]), .5, 4); al = np.array([[.82, .85, .92], [.40, .27, .18], [.52, .38, .24], [.46, .33, .22], [.10, .30, .16]])[m] * (.68 + .4 * g + .35 * w * (m > 0))[:, None]
        sn = (m > 0) * (m < 4) * ss(.62, .85, n[:, 1] + (g - .5) * .5) * .85; return al * (1 - sn[:, None]) + np.array([.84, .87, .94]) * sn[:, None]
    return sdf_render(scene, HUTCAM[0], HUTCAM[1], HUTCAM[2], (-.55, .62, -.55), C(255, 226, 190) * 1.0, C(104, 124, 168) * .62, far=30, tex=tex)


def panel_ill():
    hor = 330; n, r = peaks(911); h = 4 + (n - .5) * 30 + r ** 1.25 * 500 * ss(500, 1300, gy + (n - .5) * 420) * (1 - .5 * np.exp(-((gx - 900) / 220) ** 2)) + r * 40
    L = Land(h, (1024, 0, 74), hor, 1300, (-.7, .2, .5), near=40).trace(); f = fbm(N, N, 40, 3, 6); G = snowland(L, h, f)
    S = sky(C(70, 92, 134), C(150, 162, 186), C(236, 208, 180), hor, 1407, (C(120, 128, 154), C(248, 224, 204)), (330, 170, C(255, 220, 170) * .4, 380), .9)
    hz = C(186, 188, 204); c, k = shade_land(L, G, C(255, 226, 196) * .98, C(98, 118, 160) * .74, hz, 1500, 1.35); B = lay(S, L, c); li, am = C(255, 228, 196) * .95, C(92, 106, 142); rg = np.random.default_rng(12)
    for x, y, i in sorted(((rg.uniform(-30, W + 30), rg.uniform(440, 520), i) for i in range(46)), key=lambda q: q[1]):
        if 520 < x < 800 and rg.random() < .8: continue
        stage(B, decor(('pine_a', 'pine_b', 'pine_c', 'pine_d')[i % 4]), x, y, 130 + (y - 440) * 1.6 + rg.uniform(-18, 18), li * .8, am, -.6, hz, .42 - (y - 440) / 300, .6, None, None)
    F, m, D, pr = cached('hut1', hut); xx = np.arange(W)[None]; edge = 500 + (fbm(W, H, 200, 21, 5)[300] - .5) * 40; yy = np.arange(H)[:, None]; up = m & (D < 12.4); a = np.maximum(np.minimum(blur(m.astype(float), 1), ss(-2, 3, yy - edge[None])), blur((m & (D < 11.6)).astype(float), 1) * (yy < edge[None] + 4)); rim = C(255, 236, 206) * .7
    P = [('KING', 'walk_w', 2, -2.75, 1.7, 1.98)] + [(('swordsman', 'swordsman_shield')[i % 2], 'walk_w', i % 5, x, z, 1.66) for i, (x, z) in enumerate(((-3.6, 1.5), (-3.7, 2.7), (-4.3, 1.35), (-4.4, 2.5), (-4.0, 3.6), (-4.75, 1.5), (-4.8, 2.5), (-4.85, 3.5), (-5.65, 1.7), (-5.7, 2.7), (-5.75, 3.7), (-6.6, 2.2)))]
    for d, an, fr, x, z, hh in sorted(P, key=lambda q: -q[4]):
        px, py, s = pr((x, 0, z)); im = KING(an, fr) if d == 'KING' else unit(d, an, fr); stage(F, im, px, py + 3, hh * s, li * 1.12, am, -.7, None, 0, .8, rim, (.62, .16, .42), A=a)
    big = Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../tools/src/illyos_big.png')); K = finish(F, 12, 2, C(180, 180, 190), a); F, a = K[0], K[1]; F = np.array(F); a = np.array(a)      # he is painted already: no brush over his face
    stage(F, big, 640, 955, 800, C(255, 238, 216) * .92, C(150, 158, 182) * .9, -.5, None, 0, .92, None, None, A=a)
    t = C(180, 180, 190); b, _ = finish(B, 11, 2, t, lev=(.05, .95, 1.05)); return b, F, a


# ---------------------------------------------------------------- 7: RIZHON below them
def panel7():
    hor = 300; n, r = peaks(1301); val = np.exp(-((gx - 1040 + (n - .5) * 160) / 330) ** 4)
    h = 5 + (n - .5) * 16 + r ** 1.2 * 470 * ss(1050, 1650, gy + (n - .5) * 300) * (1 - .35 * np.exp(-((gx - 900) / 240) ** 2)) + (1 - val) * (r ** 1.1 * 330 * ss(200, 900, gy) + 20)
    town = np.exp(-(((gx - 1030) / 330) ** 4 + ((gy - 900) / 190) ** 4)); h = h * (1 - town) + 9 * town
    L = Land(h, (1024, 0, 170), hor, 1300, (.72, .30, .34), near=60).trace(); f = fbm(N, N, 40, 3, 6); G = snowland(L, h, f); pth = np.exp(-((gx - 1030 - 46 * np.sin(gy / 95)) / 8) ** 2) * ss(860, 700, gy); G = over(G, C(150, 136, 124), pth * .7)
    S = sky(C(74, 96, 134), C(156, 160, 178), C(244, 204, 166), hor, 1401, (C(140, 140, 162), C(255, 222, 196)), (1240, hor - 70, C(255, 206, 140) * .75, 340), .85)
    hz = C(196, 188, 198); c, k = shade_land(L, G, C(255, 214, 172) * 1.12, C(104, 126, 172) * .72, hz, 1900, 1.4); B = lay(S, L, c); li, am = C(255, 222, 186) * 1.05, C(104, 116, 150)
    rg = np.random.default_rng(31); Q = [('orchall', 1030, 1010, 170)]
    for i in range(7): Q.append(('wall', 1030 + (i - 3) * 77 if i != 3 else 1e9, 742, 36))
    Q += [('gate', 1030, 740, 66)] + [('walltower', 1030 + q * 77, 738, 66) for q in (-3.5, -2.5, -1.5, 1.5, 2.5, 3.5)] + [('wall', 1030 + 3.5 * 77, 800 + 60 * i, 36) for i in range(0)]
    for i in range(60):
        x, y = 1030 + rg.uniform(-245, 245), rg.uniform(770, 1090)
        if all(np.hypot(x - q[1], y - q[2]) > 36 for q in Q) and not (abs(x - 1030) < 85 and y < 1010) and np.hypot(x - 1030, y - 1010) > 85: Q.append((('orc_hut', 'orc_farmhouse', 'orc_hut', 'orc_tower')[i % 4], x, y, (40, 50, 40, 58)[i % 4]))
    for i in range(520):
        x, y = rg.uniform(380, 1700), rg.uniform(330, 1250)
        if (abs(x - 1030) > 300 or y < 690) and abs(x - 1030 - 46 * np.sin(y / 95)) > 34 and h[int(y), int(x)] < 120 and noise_at(x, y) > .5: Q.append(('pine_' + 'abcd'[i % 4], x, y, 34))
    for nme, x, y, hh in sorted(Q, key=lambda q: -q[2]):
        if x > 5e3: continue
        px, py, s, z = L.proj(x, y); hk = 1 - np.exp(-(z / 1900) ** 1.4)
        if nme == 'wall': stage(B, pic(GB + 'wall.png', False).resize((256, 100)), px, py, hh * s, li, am, -.5, hz, hk, .6, None, (.6, .1, .4)); continue
        stage(B, decor(nme) if nme[:4] == 'pine' else pic(GB + nme + '.png', False), px, py, hh * s, li, am, -.6, hz, hk, .6, None, (.6, .12, .4))
    for x, y in ((900, 900), (1160, 960), (1090, 850)): px, py, s, z = L.proj(x, y); smoke(B, px, py - 30 * s, 170, 13, C(120, 112, 120), .5, int(x), .3)
    # the ledge with DYSON, ILLYOS and the twelve
    yy, xx = np.mgrid[0:H, 0:W]; e = fbm(W, H, 300, 71, 7); top = 640 + 210 * ss(420, 1010, xx) - 70 * ss(330, -60, xx) + 300 * ss(1000, 1150, xx) - 420 * ss(1330, 1640, xx) + (e[400][None] - .5) * 60 + (fbm(W, H, 36, 74, 4)[400][None] - .5) * 12
    a = ss(-1.5, 1.5, yy - top); d = np.clip(yy - top, 0, None); lump = fbm(W, H, 130, 72, 7); g = np.gradient(blur(lump, 1)); rg_ = np.gradient(blur(fbm(W, H, 110, 75, 7, True), 1)); v = np.clip(.42 + g[1] * 22 - g[0] * 12, 0, 1); F = C(70, 82, 116) * (1 - v[..., None]) + C(214, 206, 212) * v[..., None]
    rk = np.clip(.35 + rg_[1] * 9 - rg_[0] * 6, 0, 1); F = over(F, C(34, 36, 48) * (1 - rk[..., None]) + C(134, 118, 116) * rk[..., None], ss(60, 130, d + (lump - .5) * 190)); F += C(255, 216, 170) * (np.exp(-d / 6) * .28)[..., None]
    li, am, rim = C(255, 214, 172) * .72, C(72, 82, 116), C(255, 214, 160) * 1.1; T = lambda x: float(top[0, int(np.clip(x, 0, W - 1))])
    for nme, x, dy, hh in (('pine_d', 40, 40, 330), ('pine_a', 1560, 50, 300), ('pine_c', 1470, 70, 220), ('bare_c', 1390, 80, 170)): stage(F, decor(nme), x, T(x) + dy, hh, li, am, .8, None, 0, .6, None, (.6, -.16, .4), A=a)
    stage(F, pic(GB + 'flag_human.png', False), 372, T(372) + 26, 262, li * 1.25, am * 1.1, .8, None, 0, .75, rim * .5, None, A=a)
    M = [('KING', 0, 560, 42, 176), ('ILL', 7, 664, 50, 172)] + [(('swordsman', 'swordsman_shield')[i % 2], 'idle_ne', x, dy, 146) for i, (x, dy) in enumerate(((462, 40), (380, 60), (300, 46), (226, 52), (152, 60), (90, 84), (742, 50), (828, 58), (430, 112), (330, 122), (236, 126), (560, 126)))]
    for d_, an, x, dy, hh in M:
        stage(F, KING('idle_ne') if d_ == 'KING' else ILL(an) if d_ == 'ILL' else unit(d_, an, 0), x, T(x) + dy, hh, li, am, .8, None, 0, .7, rim * .7, (.7, -.22, .4), A=a)
    t = C(200, 170, 160); b, _ = finish(B, 9, 2, t, lev=(.05, .95, 1.05)); f_, a = finish(F, 10, 2, t, a); return b, f_, a


NA = fbm(2048, 2048, 120, 55, 4)


def noise_at(x, y): return NA[int(y), int(x)]


if __name__ == '__main__':
    import time
    for k in WANT:
        t0 = time.time(); b, f, a = {1: lambda: panel13(True), 2: panel2, 3: lambda: panel13(False), 4: lambda: panel4(), 5: lambda: panel5(), 6: lambda: panel_ill(), 7: lambda: panel7()}[k]()
        save(f'{OUT}/p{k}_back.webp', b, q=86); save(f'{OUT}/p{k}_front.webp', f, a, q=86); save(f'{OUT}/prev{k}.jpg', over(b, f, a), q=88)
        print(k, '%.0fs' % (time.time() - t0), os.path.getsize(f'{OUT}/p{k}_back.webp') // 1024, os.path.getsize(f'{OUT}/p{k}_front.webp') // 1024, 'KB')
