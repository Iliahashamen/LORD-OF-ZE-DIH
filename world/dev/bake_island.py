"""Paints the island DIH for the campaign map. Everything is laid out in picture pixels (2800 x 1800) and projected back on the height field.
Run: OMP_NUM_THREADS=1 ESRGAN=/tmp/esr.pth python3 bake_island.py <work dir> [land|props|all] [scale]
Writes ../island.webp, ../island.json (town spots and roads, read by island_map.gd) and ../cloud.webp. Steps are cached in the work dir."""
import json, os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); WORK = sys.argv[1]; STEP = sys.argv[2] if len(sys.argv) > 2 else 'all'; S = float(sys.argv[3]) if len(sys.argv) > 3 else 1.
sys.path.insert(0, os.path.join(HERE, '../../intro/dev')); sys.argv = ['bake.py', WORK, '1']
import paint, bake
from paint import *
from PIL import ImageDraw
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as gf
PW, PH = 2800, 1800; W, H = int(PW * S), int(PH * S); bake.W, bake.H = W, H
GW, GH = 3700, 3120; HOR, F = -3000, 6290; CAM = (GW / 2, -5090, 3900)
GY, GX = np.mgrid[0:GH, 0:GW].astype(np.float32)

TOWN = {'rizhon': (720, 1000), 'amsterdam': (890, 590), 'bomboklat': (1400, 800), 'telka': (1850, 520), 'yorkinshtak': (2250, 950), 'batyah': (1590, 1270)}
CAMP = (800, 1190)
ROAD = {'camp': [(796, 1176), (782, 1130), (745, 1090), (728, 1040)],
        'amsterdam': [(735, 960), (775, 890), (770, 815), (835, 745), (870, 680), (880, 640)],
        'bomboklat': [(960, 625), (1060, 668), (1160, 672), (1235, 722), (1290, 775), (1350, 800)],
        'telka': [(1455, 790), (1550, 742), (1610, 664), (1700, 622), (1760, 560), (1800, 545)],
        'yorkinshtak': [(1905, 550), (1985, 618), (2010, 712), (2085, 790), (2130, 880), (2200, 925)],
        'batyah': [(1410, 850), (1450, 935), (1545, 1020), (1560, 1120), (1610, 1190), (1600, 1235)]}
COAST = [(300, 640), (400, 500), (560, 430), (700, 400), (820, 355), (1000, 340), (1180, 300), (1400, 285), (1600, 330), (1800, 290), (2050, 320), (2260, 390), (2420, 520), (2540, 700), (2585, 900), (2540, 1080), (2400, 1230),
         (2200, 1320), (2010, 1370), (1880, 1330), (1790, 1390), (1700, 1330), (1640, 1322), (1560, 1326), (1470, 1360), (1360, 1430), (1250, 1500), (1060, 1535), (850, 1560), (600, 1550), (400, 1490), (290, 1360), (250, 1180), (330, 1000), (262, 820)]
RIVER = [([(520, 1090), (560, 1030), (530, 960), (600, 905), (590, 840), (660, 800), (665, 735), (735, 700), (770, 650), (822, 612), (815, 545), (755, 505), (765, 445), (715, 410), (720, 350)], 9.),
         ([(1330, 500), (1275, 560), (1300, 620), (1235, 665), (1240, 740), (1190, 800), (1260, 870), (1250, 930), (1330, 985), (1330, 1050), (1420, 1085), (1425, 1150), (1490, 1200), (1470, 1270), (1500, 1370)], 8.),
         ([(1770, 985), (1800, 1060), (1770, 1110), (1840, 1160), (1820, 1220), (1880, 1265), (1865, 1390)], 7.)]
RIDGE = [([(330, 1180), (420, 1290), (520, 1370), (660, 1420), (820, 1430), (960, 1400)], 185, 235), ([(330, 900), (400, 1010), (440, 1110)], 110, 150), ([(1190, 430), (1340, 405), (1480, 420), (1600, 440)], 110, 185),
         ([(2330, 600), (2420, 760), (2450, 900)], 110, 185), ([(1000, 1010), (1090, 1090), (1120, 1200)], 95, 130), ([(1990, 1170), (2130, 1210), (2280, 1160)], 100, 135)]


def curve(p, n=14):
    p = np.array(p, float); q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); o = []
    for i in range(1, len(q) - 2):
        a, b, c, d = q[i - 1:i + 3]
        for t in np.arange(n) / n: o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - 3 * c + d - a) * t ** 3))
    return np.array(o + [p[-1]])


def ground(px, py, h=14):
    """Picture pixel -> grid position of a point at height h."""
    z = (CAM[2] - h) * F / (np.asarray(py, float) - HOR); return CAM[0] + (np.asarray(px, float) - PW / 2) * z / F, CAM[1] + z


def away(lines, width=2):
    """Distance of every grid cell from the lines (picture pixels)."""
    im = Image.new('L', (GW // 2, GH // 2)); d = ImageDraw.Draw(im)
    for l in lines: x, y = ground(*curve(l).T); d.line([(a / 2, b / 2) for a, b in zip(x, y)], fill=255, width=width)
    return up2(edt(np.asarray(im) == 0) * 2)


def up2(a): return np.asarray(Image.fromarray(a.astype(np.float32)).resize((GW, GH), Image.BICUBIC))


def near(name, rx, ry=None, p=2):
    x, y = ground(*(TOWN[name] if isinstance(name, str) else name)); return np.exp(-(np.abs((GX - x) / rx) ** p + np.abs((GY - y) / (ry or rx)) ** p))


def terrain():
    f = lambda cell, seed, o=6, r=False: fbm(GW, GH, cell, seed, o, r)
    im = Image.new('L', (GW // 2, GH // 2)); x, y = ground(*curve(COAST + COAST[:1]).T, 0); ImageDraw.Draw(im).polygon([(a / 2, b / 2) for a, b in zip(x, y)], fill=255)
    m = np.asarray(im) > 0; sd = up2((edt(m) - edt(~m)) * 2); n1, n2 = f(330, 3, 7), f(420, 41, 9, True); quiet = np.maximum(near('batyah', 150), near('amsterdam', 170))
    sd = sd + ((n1 - .5) * 330 + (f(60, 5, 5) - .5) * 60) * (1 - .8 * quiet)
    for px, py, r in ((180, 560, 60), (2650, 1230, 80), (2300, 1420, 60), (1130, 1640, 46), (2480, 380, 46), (560, 330, 40)):
        x, y = ground(px, py); sd = np.maximum(sd, r - np.hypot(GX - x, (GY - y) * 1.1) + (n1 - .5) * 260 + (f(60, 5, 5) - .5) * 40)
    cliff = ss(.40, .62, f(500, 12, 3)) * (1 - quiet)
    h = np.where(sd > 0, 3 + 11 * ss(0, 26, sd) + 26 * cliff * ss(2, 16, sd) + 26 * (n1 - .3) * ss(40, 320, sd), np.maximum(sd * .22, -22))
    h += (f(150, 77, 5) - .5) * 30 * ss(40, 200, sd)
    mt = 0
    for l, w, top in RIDGE:
        d = away([l]) + (n1 - .5) * w * 1.1; mt = np.maximum(mt, np.exp(-(np.clip(d, 0, None) / w) ** 2) * top)
    flat = np.zeros_like(h); road = away([v for k, v in ROAD.items()]); mt = mt * (1 - .72 * near((800, 1330), 130, 170)) * ss(-10, 90, sd) * ss(18, 150, road)
    for k, r in (('rizhon', (205, 165)), ('amsterdam', (240, 190)), ('bomboklat', (235, 190)), ('telka', (225, 175)), ('yorkinshtak', (240, 200)), ('batyah', (190, 120)), (CAMP, (72, 60))): flat = np.maximum(flat, near(k, *r, 4))
    mt *= 1 - flat; n3, n4 = f(210, 141, 8, True), f(120, 311, 6); h += mt * (.16 + .42 * n2 + .95 * n3 ** 1.25) * (.62 + .76 * n4) + ss(20, 160, mt) * (f(64, 77, 6, True) - .3) * 40; h = np.where(h > 150, 150 + (h - 150) * .55, h)
    lv = 14 - 7 * near('amsterdam', 330, 260, 4); h = h * (1 - flat) + lv * flat * ss(-4, 30, sd) + np.minimum(h, 0) * flat * (1 - ss(-4, 30, sd))
    hr = blur(h, 14); r = ss(34, 12, road) * ss(0, 20, sd); h = h * (1 - r) + hr * r
    wob = (f(150, 23, 4) - .5) * 70; wob2 = (f(30, 29, 3) - .5) * 9
    for l, w in RIVER:
        v_ = ss(150, 22, away([l]) + wob * .6); h = h * (1 - v_) + np.minimum(h, 7.5) * v_; d = away([l], 2) + wob2; b = ss(w * 1.9, w * .75, d); h = h * (1 - b) + np.minimum(h, -3.5) * b
    x, y = ground(1760, 950); lk = np.hypot((GX - x) / 1.7, GY - y) + (n1 - .5) * 90; b = ss(190, 74, lk); h = h * (1 - b) + np.minimum(h, 6) * b; b = ss(72, 52, lk); h = h * (1 - b) + np.minimum(h, -5) * b                # the lake
    # canals of NEW AMSTERDAM: two rings and two cross cuts, tied to the river
    x, y = ground(*TOWN['amsterdam']); u, v = np.abs(GX - x), np.abs(GY - y); e = ((u / 1.35) ** 3 + v ** 3) ** (1 / 3); c = np.minimum(np.abs(e - 64), np.abs(e - 128)); c = np.where((u < 210) & (v < 160), c, 99)
    c = np.minimum(c, np.where((v < 132) & (v > 60), np.abs(u - 34), 99)); c = np.minimum(c, np.where((u > 82) & (u < 260) & (GX < x), np.abs(GY - y - 4), 99)); b = ss(8.5, 5., c); h = h * (1 - b) - 4 * b
    br = ss(11, 7, road) * (h < 4) * (sd > 25); h = np.where(br > .3, 8, h)                                                                                   # bridges and causeways
    np.savez(os.path.join(WORK, 'terrain.npz'), h=h.astype(np.float32), sd=sd.astype(np.float32), road=road.astype(np.float32), br=(br > .3), mt=mt.astype(np.float32))


def ground_colour(h, sd, road, br, L):
    f = lambda cell, seed, o=6, r=False: fbm(GW, GH, cell, seed, o, r); mix = lambda a, c, k: a * (1 - k[..., None]) + c * k[..., None]
    n, g, fine = f(190, 501, 5), f(34, 502, 5), f(7, 503, 3); v = (.62 + .5 * g + .28 * fine)[..., None].astype(np.float32)
    G = (C(104, 116, 66) * np.ones((GH, GW, 1))).astype(np.float32); G = mix(G, C(150, 140, 84), ss(.44, .64, n)); G = mix(G, C(76, 94, 54), ss(.52, .36, n) * .8)
    # little fields around the towns: a turned chequer of strips, each with its own crop
    a = .42; u, w = (GX * np.cos(a) + GY * np.sin(a) + (n - .5) * 60) / 46, (GY * np.cos(a) - GX * np.sin(a) + (n - .5) * 50) / 30; iu = np.floor(u + .5 * (np.floor(w) % 2)); iw = np.floor(w); q = np.random.default_rng(4).random(8191)[((iu * 157 + iw * 1131).astype(int)) % 8191]
    crop = np.array([C(176, 156, 86), C(122, 128, 66), C(140, 112, 76), C(98, 112, 58), C(188, 172, 108)])[(q * 5).astype(int)].astype(np.float32); fu, fw = u + .5 * (iw % 2) - iu, w - iw; line = np.minimum(np.minimum(fu, 1 - fu) * 46, np.minimum(fw, 1 - fw) * 30)
    crop *= (.86 + .14 * np.sin(w * 50))[..., None] * (.62 + .38 * ss(.5, 2.6, line))[..., None]
    farm = np.maximum.reduce([near('amsterdam', 420, 320) - near('amsterdam', 210, 170, 4), near('batyah', 330, 260) - near('batyah', 160, 110, 4), near((1080, 850), 230, 170), near((1660, 860), 210, 150) * .8, near('telka', 330, 250) * .6 - near('telka', 200, 160, 4)])
    farm = ss(.36, .5, farm + (n - .5) * .8) * ss(.14, .06, L.slope) * ss(24, 50, sd) * ss(8, 14, road) * (q > .16); G = mix(G, crop, farm * .92)
    # each holder leaves a mark on the land
    k = ss(.2, .85, near('bomboklat', 400, 330) + (g - .5) * .5); G = mix(G, C(92, 80, 66), k * .85); k = ss(.3, .9, near('bomboklat', 245, 200) + (g - .5) * .3); G = mix(G, C(62, 54, 48), k * .85)
    k = ss(.2, .8, near('telka', 430, 330) + (g - .5) * .5); G = mix(G, C(146, 128, 98), k * .75); k = ss(.45, .7, near('telka', 230, 185)); G = mix(G, C(122, 114, 106), k * .8)
    k = ss(.12, .75, near('yorkinshtak', 560, 470) + (g - .5) * .5); G = mix(G, C(72, 78, 82), k * .85); k2 = ss(.50, .62, f(80, 508, 5)) * k; G = mix(G, C(64, 118, 92), k2 * .75); k = ss(.55, .85, f(120, 509, 6, True)) * k; G = mix(G, C(92, 74, 108), k * .7)
    k = ss(.4, .75, near('batyah', 185, 115) + (g - .5) * .2); G = mix(G, C(150, 136, 112), k * .8)
    k = ss(.4, .7, near('amsterdam', 235, 185, 4) + (g - .5) * .3); G = mix(G, C(128, 118, 104), k * .7)
    G *= v
    rock = ss(.10, .26, L.slope + (g - .5) * .10); rc = mix((C(122, 114, 106) * np.ones((GH, GW, 1))).astype(np.float32), C(84, 78, 94), ss(.1, .6, near('yorkinshtak', 620, 560))); G = mix(G, rc * (.4 + 1.0 * g + .25 * fine)[..., None], rock)
    G = mix(G, C(196, 180, 142) * v[..., 0][..., None], ss(6.5, 2.5, h) * ss(.12, .05, L.slope))
    # snow: deep in the south-west, melting towards NEW AMSTERDAM, a cap on every high peak
    x0, y0 = ground(560, 1180); d = np.hypot((GX - x0) / 1.12, (GY - y0) * (1 + .12 * (GY < y0))); deep = d / 700 + (n - .5) * .55 + (g - .5) * .55; snow = ss(1.02, .80, deep)
    x1, y1 = ground(*TOWN['amsterdam']); patch = ss(.52, .60, g * .6 + n * .4 + .16 * near('amsterdam', 330, 260) - .06) * near('amsterdam', 430, 360); snow = np.maximum(snow, patch * .85); snow = np.maximum(snow, ss(95, 140, h + (g - .5) * 90))
    st = .22 * ss(.95, .6, deep); snow *= 1 - ss(.32 + st, .50 + st, L.slope + (g - .5) * .34); snow *= ss(1.0, 6., h) * (1 - .55 * ss(10, 4, road)); G = mix(G, C(196, 206, 222) * (.80 + .22 * g + .06 * fine)[..., None], np.clip(snow, 0, 1))
    rd = ss(7.5, 4.2, road + (fine - .5) * 4) * ss(0, 6, h); G = mix(G, C(166, 144, 110) * (.75 + .4 * fine)[..., None], rd * .85); G = mix(G, C(120, 92, 66) * (.7 + .3 * (np.sin((GX + GY) * 1.3) > 0))[..., None], br * .9)
    return G.astype(np.float32), snow.astype(np.float32)


def land():
    p = os.path.join(WORK, 'terrain.npz')
    if not os.path.exists(p): terrain()
    z = np.load(p); h, sd, road, br = z['h'], z['sd'], z['road'], z['br']; t0 = time.time()
    solid = np.where(h > 0, h, 0.)                                                       # the light falls on the water surface, not on the sea bed
    L = Land(solid, (CAM[0], CAM[1], CAM[2]), HOR * S, F * S, (-.74, .20, .50), W, H, near=4960, far=8330); L.z = 4960 * (8330 / 4960) ** np.linspace(0, 1, 2600); print('land', time.time() - t0, flush=True)
    G, snow = ground_colour(h, sd, road, br, L); print('colour', time.time() - t0, flush=True); L.trace(); print('trace', time.time() - t0, flush=True)
    cast_ = ss(.30, .70, fbm(GW, GH, 900, 88, 4)); lam = L.at(L.lam * (.16 + .84 * L.lit))[..., None]; ao = L.at(L.ao)[..., None]
    c = L.at(G) * (C(126, 142, 170) * .74 * ao + C(255, 226, 184) * 1.42 * lam * (.86 + .14 * L.at(cast_)[..., None]))
    # sea: colour by depth, long swells, foam on the shore
    wx = L.at(sd); wn = fbm(GW, GH, 60, 91, 4); sw = np.gradient(blur(fbm(GW, GH, 26, 92, 4), 1), axis=0) * 9; q = L.at(sw); big = L.at(fbm(GW, GH, 520, 93, 4)); hh = L.at(h)
    dp = ss(0, -190, wx + (big - .5) * 160)[..., None]; w = C(92, 134, 138) * (1 - dp) + C(44, 74, 96) * dp; inland = ss(-2, 14, wx)[..., None]; w = w * (1 - inland) + C(66, 98, 112) * inland
    w = w * (.90 + .28 * big[..., None]) + np.clip(q, -.4, .5)[..., None] * C(170, 190, 200) * .20
    ln = L.at(wn); foam = np.clip(ss(-13, -2, wx + (ln - .5) * 16) * .75 + ss(5, 0, np.abs(wx + 30 + (ln - .5) * 44)) * .30 * ss(.4, .6, ln), 0, 1) * ss(6, -4, wx); w = w + (C(226, 232, 230) - w) * foam[..., None] * .8
    x, y = ground(*TOWN['amsterdam']); ice = L.at(near('amsterdam', 380, 330) + near('rizhon', 330, 300)) * ss(.5, .62, L.at(fbm(GW, GH, 40, 95, 4))) * inland[..., 0]; w = w + (C(196, 212, 222) - w) * np.clip(ice, 0, 1)[..., None] * .55
    k = ss(.9, -.4, hh)[..., None]; rim_ = np.exp(-((hh - .8) / 1.1) ** 2)[..., None] * (1 - k); c = c * (1 - .35 * rim_) * (1 - k) + w * (.80 + .20 * L.at(L.lit)[..., None]) * k
    hz = ss(.36, -.06, np.arange(H) / H)[:, None, None] * .42; c = c * (1 - hz) + C(176, 190, 202) * hz
    e = np.maximum(*[np.abs(np.roll(L.D, 1, a) - np.roll(L.D, -1, a)) for a in (0, 1)]) - 9; e = blur(ss(0, 14, e), 1); c = over(c, np.dstack([gf(c[..., i], .95) for i in range(3)]), np.clip(e * 1.6, 0, 1))      # soft outlines of the ridges
    np.savez(os.path.join(WORK, 'land%d.npz' % W), c=c.astype(np.float32), snow=snow[::4, ::4]); Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).save(os.path.join(WORK, 'land.jpg'), quality=90); print('done', time.time() - t0, flush=True)


if __name__ == '__main__':
    if STEP in ('terrain', 'all'): terrain()
    if STEP in ('land', 'all'): land()
    if STEP in ('props', 'all'):
        import island_props; island_props.run(globals())
