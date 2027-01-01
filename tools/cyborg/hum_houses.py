"""Buildings of DYSON's men: laid stone, timber and plaster, blue slate and blue flags, all made here from simple solids. Also the orc wall,
the bridges, rubble, flags and the peaks around the land.
xvfb-run -a python3 tools/cyborg/hum_houses.py [--test] [name ...]"""
import gob_houses as G
from gob_houses import *
from orc_houses import turn, flag as orc_flag, spike, skull, tusk, IRN, COAL, WAR, ASH
SLATE, SLATE2, ST, ST2, PLASTER, TIM, TIM2, WHITE, BLUE, STRAW = (.150, .215, .345), (.125, .180, .295), (.60, .59, .58), (.46, .46, .48), (.80, .74, .62), (.34, .22, .13), (.46, .32, .20), (.90, .92, .96), (.10, .21, .48), (.52, .40, .22)


def shade(c, k): return tuple(np.array(c) * k)
def box(a, b, col, mat=8):
    """A block between two corners."""
    a, b = A(*a), A(*b); m = (a + b) / 2; o = plank((m[0], a[1], m[2]), (m[0], b[1], m[2]), b[0] - a[0], b[2] - a[2], col, (0, 0, 1)); o["mat"] = mat; return o


def roof(x0, x1, z0, z1, y0, y1, col=SLATE, rows=7, seed=1, over=.16, along="x", tile=.20):
    """Two slopes of slates laid in rows, the ridge along x or z, and the boards at its ends."""
    if along == "z": return [dict(q, v=(np.asarray(q["v"])[:, [2, 1, 0]]).astype("f4"), n=np.asarray(q["n"])[:, [2, 1, 0]]) for q in roof(z0, z1, x0, x1, y0, y1, col, rows, seed, over, "x", tile)]
    r_ = np.random.default_rng(seed); o = []; zm = (z0 + z1) / 2; X0, X1 = x0 - over, x1 + over; n = max(3, int(round((X1 - X0) / tile)))
    for s in (-1, 1):
        ze = (z1 if s > 0 else z0) + s * over; ye = y0 - (y1 - y0) * over / ((z1 - z0) / 2)
        for i in range(rows):
            a, b = i / rows, (i + 1.22) / rows; lift = .06
            for k in range(n):
                x = X0 + (k + .5) * (X1 - X0) / n; P = lambda u: A(x, y1 + (ye - y1) * u + lift, zm + (ze - zm) * u); o.append(plank(P(a) - A(0, .03, 0), P(min(b, 1.03)), (X1 - X0) / n * .965, .05, shade(col, r_.uniform(.74, 1.22)), (0, 1, s))); o[-1]["mat"] = 4
        for x in (X0, X1): o.append(beam((x, y1 + .03, zm), (x, ye, ze), .055, TIM))
    o.append(beam((X0 - .04, y1 + .07, zm), (X1 + .04, y1 + .07, zm), .075, shade(col, .72)))
    return o


def gable(x0, x1, z0, z1, y0, y1, col=PLASTER, mat=9, along="x"):
    """The triangle walls under the ridge."""
    o = []
    for i in range(7):
        u0, u1 = i / 7, (i + 1) / 7; y = y0 + (y1 - y0) * u0; Y = y0 + (y1 - y0) * u1; h = 1 - (u0 + u1) / 2
        if along == "x": zm, w = (z0 + z1) / 2, (z1 - z0) / 2 * h; o.append(box((x0, y, zm - w), (x1, Y + .01, zm + w), col, mat))
        else: xm, w = (x0 + x1) / 2, (x1 - x0) / 2 * h; o.append(box((xm - w, y, z0), (xm + w, Y + .01, z1), col, mat))
    return o


def frame_(x0, x1, z0, z1, y0, y1, n=3, m=2):
    """Timber on the two walls that the player sees."""
    y1 -= .10
    o = [beam((x, y0, z1 + .02), (x, y1, z1 + .02), .055, TIM) for x in np.linspace(x0, x1, n + 1)] + [beam((x1 + .02, y0, z), (x1 + .02, y1, z), .055, TIM) for z in np.linspace(z0, z1, m + 1)]
    for y in (y0, y1): o += [beam((x0, y, z1 + .03), (x1, y, z1 + .03), .06, TIM), beam((x1 + .03, y, z0), (x1 + .03, y, z1), .06, TIM)]
    for i, (a, b) in enumerate(zip(np.linspace(x0, x1, n + 1), np.linspace(x0, x1, n + 1)[1:])):
        if i % 2 == 0: o.append(beam((a, y0, z1 + .025), (b, y1, z1 + .025), .04, TIM2))
    return o + [beam((x1 + .025, y0, z1), (x1 + .025, y1, (z0 + z1) / 2), .04, TIM2)]


def lit(p, w, h, side="z"):
    """A window with warm light."""
    p = A(*p); a, d = (A(1, 0, 0), A(0, 0, 1)) if side == "z" else (A(0, 0, 1), A(1, 0, 0)); e = d * .03; o = [plank(p - a * w / 2 + e, p + a * w / 2 + e, .03, h, (1., .70, .30), tuple(d) if side == "q" else (0, 1, 0))]; o[0]["mat"] = 2
    return o + [beam(p - a * w * .56 + A(0, s * h * .54, 0) + e * 2, p + a * w * .56 + A(0, s * h * .54, 0) + e * 2, .035, TIM) for s in (-1, 1)] + [beam(p + a * s * w * .54 - A(0, h * .54, 0) + e * 2, p + a * s * w * .54 + A(0, h * .54, 0) + e * 2, .035, TIM) for s in (-1, 0, 1)]


def crown(x0, x1, z0, z1, y, col=ST, n=4, h=.24):
    """Battlements around a flat top."""
    o = [box((x0 - .06, y - .14, z0 - .06), (x1 + .06, y, z1 + .06), shade(col, .92))]
    for u in np.linspace(0, 1, n):
        x = x0 + (x1 - x0) * u; z = z0 + (z1 - z0) * u; b = min(x1 - x0, z1 - z0) / n * .32
        o += [box((x - b, y, q - .07), (x + b, y + h, q + .07), col) for q in (z0, z1)] + [box((q - .07, y, z - b), (q + .07, y + h, z + b), col) for q in (x0, x1)]
    return o


def spire(x, z, r, y0, y1, col=SLATE, rows=6, seed=2):
    """A four-sided pointed roof of slates."""
    r_ = np.random.default_rng(seed); o = []; c = A(x, 0, z)
    for d, s in ((A(0, 0, 1), A(1, 0, 0)), (A(0, 0, -1), A(1, 0, 0)), (A(1, 0, 0), A(0, 0, 1)), (A(-1, 0, 0), A(0, 0, 1))):
        for i in range(rows):
            a, b = i / rows, min(1.02, (i + 1.25) / rows); n = max(1, int(round(r * 2 * b / .24)))
            for k in range(n): u = (k + .5) / n * 2 - 1; P = lambda t: c + d * r * t + s * u * r * t + A(0, y1 + (y0 - y1) * t, 0); o.append(plank(P(max(a, .04)), P(b), r * 2 * b / n * .98, .045, shade(col, r_.uniform(.80, 1.14)), tuple(d + A(0, 1, 0)))); o[-1]["mat"] = 4
    return o + [tube((x, y1 - .1, z), (x, y1 + .28, z), .04, GOLD, .008, 8), ball((x, y1 + .02, z), .075, GOLD, 1, 8)]


def dia(m, d, r):
    """A white diamond."""
    m, d = A(*m), A(*d); d = d / np.linalg.norm(d); a = np.cross(A(0, 1, 0), d); v = [m + A(0, r * 1.15, 0), m + a * r * .8, m - A(0, r * 1.15, 0), m - a * r * .8]; return part(v, [d] * 4, [(0, 1, 2), (0, 2, 3)], WHITE, 7)


def pennon(p, h, w=.72):
    """The blue flag with the white diamond, turned to the player."""
    p = A(*p); d = A(.707, 0, -.707); y = h * .97; a = p + A(0, y, 0) + d * .04; b = a + d * w + A(0, -.05, 0); o = [beam(p, p + A(0, h, 0), .045, TIM), ball(p + A(0, h + .04, 0), .075, GOLD, 1, 8), cloth(a, b, (0, -w * .68, 0), BLUE, 6, .04)]
    m = (a + b) / 2 - A(0, w * .34, 0) + A(.06, .05, .06); return o + [dia(m, (1, 0, 1), w * .22)]


def drape(p, w, h, side="z"):
    """A banner on a wall."""
    p = A(*p); a, d = (A(1, 0, 0), A(0, 0, 1)) if side == "z" else (A(0, 0, -1), A(1, 0, 0)); m = p - A(0, h * .5, 0) + d * .075
    return [beam(p - a * w * .6 + d * .05, p + a * w * .6 + d * .05, .03, TIM), cloth(p - a * w / 2 + d * .04, p + a * w / 2 + d * .04, (0, -h, 0), BLUE, 4, .0)] + [dia(m, d, w * .34)]


def door_(p, w, h, side="z"): return door(p, w, h, 0. if side == "z" else np.pi / 2, TIM2)
def stack(x, z, y0, y1, r=.15): return [box((x - r, y0, z - r), (x + r, y1, z + r), shade(ST, .85)), box((x - r * 1.25, y1, z - r * 1.25), (x + r * 1.25, y1 + .08, z + r * 1.25), ST2)], (x, y1 + .12, z)
def logs_(c, n, l, r=.13, rows=3, seed=1):
    r_ = np.random.default_rng(seed); o = []; c = A(*c)
    for j in range(rows):
        for i in range(n - j): p = c + A((i + j * .5) * r * 2.05, r + j * r * 1.75, 0); k = shade((.44, .31, .20), r_.uniform(.8, 1.15)); o += [tube(p, p + A(0, 0, l), r, k, k=10, mat=3), tube(p + A(0, 0, l), p + A(0, 0, l + .012), r * .88, (.78, .62, .42), k=10, mat=4)]
    return o


def sacks(c, n, seed=1): r_ = np.random.default_rng(seed); return [ball(A(*c) + A(r_.uniform(-.28, .28), .14 + .13 * (i // 3), r_.uniform(-.22, .22)), .17, shade((.70, .58, .40), r_.uniform(.85, 1.1)), 7, 9, (1.1, .9, .9)) for i in range(n)]
def crate(c, s, col=TIM2): c = A(*c); return [box(c - A(s / 2, 0, s / 2), c + A(s / 2, s, s / 2), col, 3)] + [beam(c + A(-s / 2, y, s / 2 + .01), c + A(s / 2, y, s / 2 + .01), .025, TIM) for y in (.03, s)] + [beam(c + A(s / 2 + .01, y, -s / 2), c + A(s / 2 + .01, y, s / 2), .025, TIM) for y in (.03, s)]
def target(c, r=.34): c = A(*c); d = A(.5, .25, .85); d /= np.linalg.norm(d); m = c + A(0, .62, 0); return [beam(c + A(-.25, 0, .05), m, .035, TIM), beam(c + A(.25, 0, .05), m, .035, TIM), beam(c + A(0, 0, -.35), m, .035, TIM)] + [tube(m + d * (.02 * i), m + d * (.02 * i + .05), r * k, q, k=18, mat=4) for i, (k, q) in enumerate(((1, STRAW), (.78, WHITE), (.54, (.70, .12, .10)), (.28, WHITE)))]
def spears(c, n=4): c = A(*c); return [beam(c + A(0, .6, 0), c + A(n * .17, .6, 0), .03, TIM)] + [q for i in range(n) for q in (beam(c + A(i * .17, 0, .16), c + A(i * .17 + .02, 1.35, -.05), .02, TIM2), spike(c + A(i * .17 + .02, 1.35, -.05), c + A(i * .17 + .02, 1.60, -.09), .045))]
def rail(a, b, n, h=.42): a, b = A(*a), A(*b); P = [a + (b - a) * i / n for i in range(n + 1)]; return [beam(p, p + A(0, h, 0), .04, TIM) for p in P] + [beam(a + A(0, y, 0), b + A(0, y + .02, 0), .028, TIM2) for y in (h * .45, h * .85)]
def move(P, d): return [dict(q, v=(np.asarray(q["v"]) + A(*d)).astype("f4")) for q in P]
def honour(t, spots):
    """What a better house gets: flags, then gold and fires."""
    o = []
    for i, (x, z, h) in enumerate(spots[:t]): o += pennon((x, 0, z), h, .62)
    return o


def house(t=0):
    o = [box((-.95, 0, -.75), (.95, .42, .75), ST)] + [box((-.90, .42, -.70), (.90, 1.15, .70), PLASTER, 9)] + frame_(-.90, .90, -.70, .70, .42, 1.15) + gable(-.90, .90, -.70, .70, 1.15, 1.95) + roof(-.90, .90, -.70, .70, 1.15, 1.98, seed=3); s, tip = stack(-.45, -.30, 1.2, 2.25); o += s
    o += door_((-.35, 0, .77), .42, .80) + lit((.38, .80, .72), .34, .32) + lit((.92, .80, -.05), .30, .32, "x") + lit((.92, 1.42, 0), .22, .22, "x") + logs_((1.02, 0, -.55), 2, .62, .10, 2) + rocks((0, 0, 0), (1.05, .9, .10), 8, seed=4) + keg((.72, 0, .95), .14, .32)
    if t: o += [box((-1.45, 0, -.62), (-.95, .85, .45), ST)] + roof(-1.45, -.95, -.62, .45, .85, 1.28, SLATE2, 3, 5, .10, "z")
    if t > 1: o += spire(.55, -.05, .34, 1.72, 2.55, SLATE, 4)
    return o + honour(t, [(1.28, .80, 1.7), (-1.50, .80, 1.7)]), [tip]


def shaft_(z=.55): return [tube((0, .50, z - .5), (0, .50, z), .56, (.05, .04, .04), k=18, mat=2)] + [beam((-.58, 0, z + .05), (-.52, 1.10, z + .03), .10, TIM), beam((.58, 0, z + .05), (.52, 1.10, z + .03), .10, TIM), beam((-.80, 1.10, z + .05), (.80, 1.13, z + .05), .11, TIM)]
def mine(t=0):
    o = move(peak(77, 2.0, 2.1, True, (.50, .49, .49), zoom=1.35)()[0], (-.25, 0, -.75)) + rocks((-.2, 0, -.1), (1.55, .8, .36), 15, (.52, .51, .52), 42) + shaft_(.72) + lantern((-.30, .92, .90), (1., .72, .30), .09)
    r_ = np.random.default_rng(9); o += [ball((np.cos(a) * q - .25, y, np.sin(a) * q - .75), .075, GOLD, 1, 6, (1.3, .8, 1)) for a, y, q in ((1.0, .8, 1.35), (.6, 1.2, 1.1), (1.9, 1.0, 1.25), (2.2, .6, 1.45), (.2, .7, 1.4), (1.5, 1.45, .85))]
    o += [beam((s, .03, .6), (s, .03, 2.0), .03, IRN) for s in (-.17, .19)] + [beam((-.28, .015, z), (.30, .015, z), .035, TIM) for z in (.9, 1.2, 1.5, 1.8)]; c = A(.01, .12, 1.45); o += [box(c + A(-.24, 0, -.30), c + A(.24, .32, .30), TIM2, 3)] + [ball(c + A(r_.uniform(-.16, .16), .36, r_.uniform(-.22, .22)), .09, GOLD, 1, 7) for _ in range(12)] + [tube(c + A(.25, 0, z), c + A(.30, 0, z), .10, IRN, k=10) for z in (-.17, .17)]
    o += [box((.90, 0, .15), (1.75, .78, .95), PLASTER, 9)] + frame_(.90, 1.75, .15, .95, .05, .78, 2, 2) + gable(.90, 1.75, .15, .95, .78, 1.20, along="x") + roof(.90, 1.75, .15, .95, .78, 1.22, SLATE, 4, 6, .12) + lit((1.32, .45, .97), .24, .24)
    if t: o += [beam((-1.3, 0, .7), (-1.15, 1.9, .3), .07, TIM), beam((-.8, 0, .9), (-1.15, 1.9, .3), .07, TIM), beam((-1.15, 1.85, .3), (-.3, 2.15, .6), .06, TIM), beam((-.3, 2.1, .6), (-.3, 1.3, .6), .018, ROPE)] + crate((-.3, 1.05, .6), .28)
    if t > 1: o += crate((1.1, 0, 1.35), .30) + [ball((1.1 + x, .34, 1.35 + z), .08, GOLD, 1, 7) for x, z in ((0, 0), (.08, .05), (-.08, .03), (.02, -.08))]
    return o + honour(t, [(1.95, .05, 1.8), (-1.55, .55, 2.0)]), []


def farm(t=0):
    o = [box((-1.35, 0, -1.30), (.25, .35, -.30), ST), box((-1.30, .35, -1.25), (.20, 1.0, -.35), PLASTER, 9)] + frame_(-1.30, .20, -1.25, -.35, .35, 1.0) + gable(-1.30, .20, -1.25, -.35, 1.0, 1.70) + roof(-1.30, .20, -1.25, -.35, 1.0, 1.72, STRAW, 5, 8) + door_((-.95, 0, -.28), .40, .78) + lit((-.25, .68, -.33), .32, .28)
    r_ = np.random.default_rng(5); o += [box((-1.45, -.02, .05), (1.50, .06, 1.45), (.36, .25, .16), 5)]
    for i in range(8):                                                                       # ripe rows
        for k in range(42): x, z = -1.35 + i * .39 + r_.uniform(-.07, .07), .12 + k * .031; h = r_.uniform(.24, .38); o += [tube((x + r_.uniform(-.04, .04), .05, z), (x + r_.uniform(-.09, .09), h, z), .012, shade((.70, .55, .30), r_.uniform(.7, 1.1)), .026, 4, 3)]
    o += rail((-1.55, 0, 1.55), (1.60, 0, 1.55), 7) + rail((1.60, 0, 1.55), (1.60, 0, -1.25), 6) + rail((.45, 0, -1.30), (1.60, 0, -1.30), 3)
    for x, z, s in ((.95, -.75, 1.), (1.25, -.35, .8)): o += [lathe((x, 0, z), [(.30 * s, 0), (.33 * s, .18 * s), (.24 * s, .42 * s), (.05, .58 * s), (0, .6 * s)], STRAW, 3, 14, seed=int(x * 9))]
    if t: o += [lathe((1.05, 0, -.95), [(.42, 0), (.38, .7), (.33, 1.35)], PLASTER, 9, 16, seed=3)] + spire(1.05, -.95, .46, 1.35, 1.95, SLATE, 4)
    if t > 1: c = A(1.05, 1.30, -.52); o += [q for i in range(4) for d in (A(np.cos(i * 1.571 + .5), np.sin(i * 1.571 + .5), 0),) for q in (beam(c, c + d * .95, .03, TIM), cloth(c + d * .2, c + d * .92, A(-d[1], d[0], 0) * .26, WHITE, 4, .01))]
    return o + honour(t, [(1.85, 1.0, 1.6), (-1.75, .9, 1.6)]), []


def lumber(t=0):
    o = [beam((x, 0, z), (x, h, z), .075, TIM) for x in (-1.15, -.1, .95) for z, h in ((-1.0, 1.55), (.25, 1.15))] + roof(-1.15, .95, -1.0, .25, 1.12, 1.78, SLATE, 5, 9) + [box((-1.15, 0, -1.02), (.95, 1.0, -.95), TIM2, 3)]
    o += gear((-.10, .62, .05), .46, (.72, .74, .78), 18) + [box((-1.0, .48, -.18), (.85, .56, .32), TIM2, 3), tube((-1.05, .68, .10), (-.15, .68, .10), .14, (.48, .34, .22), k=12, mat=3)] + [beam((x, 0, z), (x, .5, z), .04, TIM) for x in (-.9, .75) for z in (-.1, .25)]
    o += logs_((-1.45, 0, .62), 5, .95, .14, 3) + [box((.35 + i * .02, .02 + i * .07, .70), (1.45 - i * .02, .08 + i * .07, 1.20), shade((.80, .62, .40), .9 + .05 * (i % 3)), 3) for i in range(3 + 2 * t)] + [tube((1.35, 0, .1), (1.35, .30, .1), .20, (.44, .32, .20), k=12, mat=3), beam((1.30, .30, .1), (1.62, .72, .2), .03, TIM2), plank((1.52, .62, .18), (1.70, .74, .22), .04, .18, IRN)]
    if t: o += logs_((-1.35, 0, -1.75), 4, .6, .13, 2)
    if t > 1: o += [box((1.05, 0, -1.0), (1.65, 1.2, -.35), ST)] + roof(1.05, 1.65, -1.0, -.35, 1.2, 1.62, SLATE2, 3, 7, .1)
    return o + honour(t, [(1.90, .65, 1.8), (-1.75, .25, 1.8)]), []


def quarry(t=0):
    o = move(peak(78, 1.35, 1.7, True, (.62, .61, .62), zoom=1.3)()[0], (-.35, 0, -.95)) + [box((-1.25 + i * .5, 0, -.3 + .12 * (i % 2)), (-.85 + i * .5, .35 + .2 * (i % 3), .05 + .12 * (i % 2)), shade(ST, .95 + .05 * (i % 2)), 5) for i in range(4)]
    r_ = np.random.default_rng(6)
    for i in range(7 + 3 * t): x, z, y = (i % 4) * .42 - 1.15, .65 + .42 * ((i // 4) % 2), .28 * (i // 8); o.append(box((x, y, z), (x + .36, y + .27, z + .34), shade((.68, .67, .66), r_.uniform(.88, 1.08)), 5))
    p = A(.95, 0, -.15); o += [beam(p + A(-.35, 0, .35), p + A(0, 1.9, 0), .07, TIM), beam(p + A(.45, 0, .25), p + A(0, 1.9, 0), .07, TIM), beam(p + A(0, 0, -.45), p + A(0, 1.9, 0), .07, TIM), beam(p + A(.55, 1.55, .1), p + A(-1.25, 2.25, .35), .065, TIM2), beam(p + A(-1.2, 2.22, .34), p + A(-1.2, .95, .40), .02, ROPE), box(p + A(-1.38, .68, .22), p + A(-1.02, .95, .58), (.70, .69, .68), 5), box(p + A(.40, 1.25, -.05), p + A(.72, 1.6, .25), ST2, 5)]
    o += [box((.75, 0, .75), (1.65, .70, 1.45), ST)] + roof(.75, 1.65, .75, 1.45, .70, 1.15, SLATE, 4, 12, .12) + door_((1.15, 0, 1.47), .34, .58)
    if t: o += crate((.35, 0, 1.55), .30) + keg((0, 0, 1.6), .15, .34)
    return o + rocks((-.2, 0, .3), (1.5, 1.1, .13), 12, (.64, .63, .64), 52) + honour(t, [(1.85, .35, 1.8), (-1.60, .35, 1.8)]), []


def barracks(t=0):
    o = [box((-1.55, 0, -1.05), (.75, .95, .85), ST)] + [box((-1.50, .95, -1.0), (.70, 1.55, .80), PLASTER, 9)] + frame_(-1.50, .70, -1.0, .80, .95, 1.55, 5, 3) + gable(-1.50, .70, -1.0, .80, 1.55, 2.45) + roof(-1.50, .70, -1.0, .80, 1.55, 2.48, SLATE, 7, 21)
    o += [box((.60, 0, -.15), (1.55, 2.55, .95), ST)] + crown(.60, 1.55, -.15, .95, 2.68) + [beam((1.07, 2.6, .4), (1.07, 2.75, .4), .05, TIM)] + pennon((1.07, 2.6, .40), 1.35, .80) + drape((1.57, 2.25, .40), .52, 1.15, "x") + lit((1.07, 1.9, .97), .20, .36) + door_((-.45, 0, .88), .78, 1.02) + [box((-.95, 1.02, .85), (.05, 1.14, 1.02), ST2)]
    o += drape((-1.15, .92, .86), .42, .78) + drape((.25, .92, .86), .42, .78) + lit((-.95, 1.25, .82), .30, .30) + lit((.20, 1.25, .82), .30, .30) + spears((-1.50, 0, 1.25), 5) + target((1.15, 0, 1.55)) + crate((.35, 0, 1.30), .30); s, tip = stack(-1.0, -.55, 1.6, 2.75); o += s
    if t: o += [box((-2.15, 0, -.95), (-1.55, 1.25, -.05), ST)] + roof(-2.15, -1.55, -.95, -.05, 1.25, 1.72, SLATE2, 4, 23, .1, "z")
    if t > 1: o += spire(1.07, .40, .62, 2.75, 3.75, SLATE, 6)
    return o + rocks((0, 0, 0), (1.9, 1.3, .11), 9, seed=21) + honour(t, [(1.95, .55, 2.2), (-2.05, .75, 2.0)]), [tip]


def archery(t=0):
    o = [box((-1.45, 0, -1.15), (.55, .45, -.05), ST), box((-1.40, .45, -1.10), (.50, 1.15, -.10), PLASTER, 9)] + frame_(-1.40, .50, -1.10, -.10, .45, 1.15, 4, 2) + gable(-1.40, .50, -1.10, -.10, 1.15, 1.90) + roof(-1.40, .50, -1.10, -.10, 1.15, 1.92, SLATE, 6, 31) + door_((-.45, 0, -.02), .50, .85) + drape((-1.05, 1.08, -.08), .36, .58) + drape((.15, 1.08, -.08), .36, .58)
    o += target((-1.20, 0, .95), .40) + target((-.25, 0, 1.15), .40) + target((.70, 0, .95), .40)
    o += [beam((x, 0, z), (x * .96 + .05, 1.75, z * .96), .07, TIM) for x in (.85, 1.55) for z in (-1.0, -.3)] + [box((.72, 1.72, -1.15), (1.68, 1.80, -.15), TIM2, 3)] + rail((.75, 1.8, -.18), (1.65, 1.8, -.18), 4, .30) + rail((1.66, 1.8, -1.12), (1.66, 1.8, -.18), 4, .30) + spire(1.20, -.65, .62, 2.55, 3.15, SLATE, 4) + [beam((x, 1.8, z), (x, 2.58, z), .045, TIM) for x in (.80, 1.60) for z in (-1.05, -.25)]
    if t: o += target((1.45, 0, .45), .34)
    return o + rail((-1.65, 0, 1.55), (1.25, 0, 1.55), 6) + honour(t, [(1.75, .95, 1.9), (-1.80, .35, 1.9)]), []


def siegeyard(t=0):
    o = [box((-1.6, 0, -1.2), (.9, 1.05, -.1), ST)] + [box((-1.55, 1.05, -1.15), (.85, 1.50, -.15), PLASTER, 9)] + frame_(-1.55, .85, -1.15, -.15, 1.05, 1.50, 5, 2) + gable(-1.55, .85, -1.15, -.15, 1.50, 2.25) + roof(-1.55, .85, -1.15, -.15, 1.50, 2.28, SLATE, 6, 41) + [box((-1.30, 0, -.12), (-.35, 1.0, -.04), (.07, .05, .04), 4), box((-.05, 0, -.12), (.70, .95, -.04), (.07, .05, .04), 4)] + [beam((x, 0, -.02), (x, 1.05, -.02), .07, TIM) for x in (-1.35, -.30, -.10, .75)]
    for s in (-1, 1): o += [beam((-.9, .25, .85 + s * .28), (.35, .25, .85 + s * .28), .06, TIM2)] + [tube((x, .22, .85 + s * .34), (x, .22, .85 + s * .42), .22, TIM, k=14, mat=3) for x in (-.7, .15)] + [beam((-.25, .25, .85 + s * .26), (-.15, .95, .85 + s * .22), .05, TIM)]
    o += [beam((-.65, .35, .85), (.35, 1.45, .85), .06, TIM2), ball((.36, 1.50, .85), .17, ST2, 5, 9), beam((-.15, .92, .58), (-.15, .92, 1.12), .05, TIM)]                       # the engine in the yard
    o += [ball((1.05 + .24 * (i % 3), .13 + .20 * (i // 3), .95 + .22 * (i % 2)), .14, ST2, 5, 8) for i in range(5)] + rail((1.05, 0, -1.2), (1.85, 0, -1.2), 2) + rail((1.85, 0, -1.2), (1.85, 0, .35), 4) + [lathe((1.45, 0, -.65), [(.30, 0), (.32, .2), (.2, .42), (0, .5)], STRAW, 3, 12, seed=2)] + drape((.90, 1.0, -.65), .5, .85, "x"); s, tip = stack(-1.1, -.75, 1.6, 2.65); o += s
    if t: o += crate((-1.45, 0, .55), .34) + crate((-1.45, .34, .55), .24)
    if t > 1: o += spire(-.35, -.65, .45, 2.05, 3.0, SLATE, 5)
    return o + honour(t, [(1.90, .80, 2.1), (-1.90, .30, 2.1)]), [tip]


def smithy(t=0):
    o = [box((-1.25, 0, -1.0), (.35, 1.15, .45), ST)] + gable(-1.25, .35, -1.0, .45, 1.15, 1.90, ST, 8) + roof(-1.25, .35, -1.0, .45, 1.15, 1.92, SLATE, 6, 51) + door_((-.75, 0, .48), .46, .88) + lit((-.10, .70, .47), .30, .28) + [beam((x, 0, z), (x, 1.05, z), .07, TIM) for x, z in ((1.35, .50), (1.35, -.95), (.45, .50))] + [plank((.35, 1.28, -.25), (1.50, 1.0, -.25), 1.65, .07, SLATE2, (0, 1, 0))]
    o += [box((.60, 0, -.85), (1.25, .55, -.35), ST), box((.68, .50, -.78), (1.17, .58, -.42), FIRE, 2)] + [tube((.78 + .12 * i, .55, -.6), (.80 + .12 * i, .85 + .1 * (i % 2), -.6), .08, (1., .62, .18), .01, 8, 2) for i in range(3)] + [tube((.95, 0, .25), (.95, .30, .25), .15, TIM2, k=10, mat=3), box((.75, .30, .16), (1.18, .42, .34), IRN, 1), tube((1.16, .38, .25), (1.38, .38, .25), .06, IRN, .01, 8)]; s, tip = stack(.55, -.75, 0, 2.45, .22); o += s
    o += keg((1.55, 0, .75), .17, .36) + [plank((.10, .25, .85), (.40, .60, .62), .05, .45, IRN), beam((-.1, 0, .85), (.1, .85, .6), .025, TIM2)] + drape((.37, 1.02, .05), .4, .7, "x")
    if t: o += [box((-1.75, 0, -.8), (-1.25, .8, .2), ST)] + roof(-1.75, -1.25, -.8, .2, .8, 1.2, SLATE2, 3, 53, .1, "z")
    return o + rocks((0, 0, 0), (1.5, 1.15, .1), 8, seed=55) + honour(t, [(1.75, .05, 1.9), (-1.65, .65, 1.9)]), [tip]


def tower(t=0):
    h = 2.45 + .18 * t; o = [box((-.62, 0, -.62), (.62, .35, .62), shade(ST, .9)), box((-.52, .35, -.52), (.52, h, .52), ST)] + crown(-.60, .60, -.60, .60, h + .14) + [beam((x, h + .1, z), (x, h + .95, z), .05, TIM) for x in (-.45, .45) for z in (-.45, .45)] + spire(0, 0, .74, h + .90, h + 1.75, SLATE, 5) + door_((0, 0, .64), .38, .72) + drape((.54, h - .15, 0), .48, 1.0, "x") + drape((0, h - .15, .54), .48, 1.0) + [box((-.07, 1.0, .50), (.07, 1.38, .54), (.05, .04, .05), 4)]
    return o + rocks((0, 0, 0), (.8, .8, .14), 8, seed=61) + honour(t, [(.95, .35, 1.7), (-.95, .55, 1.7)]), []


def camp(t=0):
    o = [box((-1.35, 0, -1.05), (1.15, .55, .75), ST), box((-1.30, .55, -1.0), (1.10, 1.30, .70), PLASTER, 9)] + frame_(-1.30, 1.10, -1.0, .70, .55, 1.30, 5, 3) + gable(-1.30, 1.10, -1.0, .70, 1.30, 2.35) + roof(-1.30, 1.10, -1.0, .70, 1.30, 2.38, SLATE, 8, 71) + door_((-.10, 0, .78), .78, 1.02) + [beam((-.62, 0, 1.25), (-.62, 1.15, 1.25), .06, TIM), beam((.42, 0, 1.25), (.42, 1.15, 1.25), .06, TIM)] + roof(-.62, .42, .70, 1.25, 1.12, 1.55, SLATE2, 4, 72, .12, "z") + lit((-.90, .92, .72), .36, .36) + lit((.78, .92, .72), .36, .36) + lit((1.12, .92, -.15), .40, .36, "x") + lit((1.12, 1.62, -.15), .28, .28, "x") + drape((1.13, 1.25, .45), .38, .9, "x") + drape((1.13, 1.25, -.72), .38, .9, "x"); s, tip = stack(-.75, -.60, 1.5, 2.85, .18); o += s
    o += pennon((-1.75, 0, .95), 2.5, .95) + logs_((1.35, 0, -.65), 3, .85, .12, 2) + sacks((.95, 0, 1.15), 5) + crate((1.45, 0, .80), .34) + keg((1.15, 0, 1.55), .16, .36) + keg((1.45, 0, 1.35), .16, .36) + rail((-2.0, 0, 1.55), (-.75, 0, 1.55), 3) + [brazier_((-.95, 0, 1.15))[i] for i in range(len(brazier_((-.95, 0, 1.15))))]
    if t: o += [box((-2.15, 0, -1.0), (-1.35, 1.85, -.15), ST)] + crown(-2.15, -1.35, -1.0, -.15, 1.98, n=3)
    if t > 1: o += spire(-1.75, -.58, .55, 2.15, 3.15, SLATE, 6) + spire(.35, -.15, .40, 2.25, 3.10, SLATE, 5)
    return o + rocks((-.1, 0, -.1), (1.8, 1.35, .12), 12, seed=75) + honour(t, [(1.75, .25, 2.2), (.95, 1.95, 1.9)]), [tip]


def brazier_(p, s=.9): p = A(*p); return [beam(p, p + A(0, .55 * s, 0), .05 * s, IRN), tube(p + A(0, .50 * s, 0), p + A(0, .72 * s, 0), .10 * s, IRN, .24 * s, 12)] + [tube(p + A(x * s, .68 * s, z * s), p + A(x * 1.6 * s, (.68 + h) * s, z * s), r * s, c, .008, 8, 2) for x, z, h, r, c in ((-.09, 0, .30, .10, (1., .36, .10)), (.10, -.02, .36, .10, (1., .36, .10)), (0, -.03, .52, .12, (1., .48, .12)), (.01, .07, .30, .08, (1., .80, .35)))]


def market(t=0):
    o = []
    for x, z, c in ((-1.15, .55, BLUE), (.15, .75, (.72, .70, .66)), (1.35, .25, BLUE)):
        for s in (-1, 1): o += [beam((x + s * .52, 0, z + .45), (x + s * .52, .95, z + .45), .045, TIM), beam((x + s * .52, 0, z - .40), (x + s * .52, 1.30, z - .40), .045, TIM)]
        o += [cloth((x - .62 + i * .31, 1.34, z - .46), (x - .31 + i * .31, 1.34, z - .46), (0, -.42, 1.08), c if i % 2 else WHITE, 2, .03) for i in range(4)] + [box((x - .48, .38, z + .12), (x + .48, .46, z + .50), TIM2, 3)] + [ball((x - .36 + i * .18, .53, z + .32), .085, ((.72, .20, .12), (.85, .62, .18), (.35, .55, .22), (.75, .45, .20), GOLD)[(i + int(x * 3)) % 5], 4, 8) for i in range(5)]
    o += [box((-1.1, 0, -1.25), (.9, .5, -.35), ST), box((-1.05, .5, -1.20), (.85, 1.25, -.40), PLASTER, 9)] + frame_(-1.05, .85, -1.20, -.40, .5, 1.25, 4, 2) + gable(-1.05, .85, -1.20, -.40, 1.25, 1.95) + roof(-1.05, .85, -1.20, -.40, 1.25, 1.98, SLATE, 6, 81) + lit((-.6, .9, -.38), .3, .3) + lit((.4, .9, -.38), .3, .3) + drape((-.1, 1.2, -.38), .4, .7)
    return o + crate((-1.7, 0, -.15), .34) + keg((1.75, 0, .95), .16, .36) + sacks((-.5, 0, 1.45), 5) + honour(t + 1, [(-1.85, .45, 2.0), (1.95, -.35, 2.0), (.8, 1.6, 1.8)]), []


def hall(t=0):
    o = [box((-1.55, 0, -1.55), (1.55, .30, 1.55), shade(ST, .85)), box((-1.15, .3, -1.15), (1.15, 2.9, 1.15), ST)] + crown(-1.20, 1.20, -1.20, 1.20, 3.05, n=6) + [box((-.72, 3.0, -.72), (.72, 4.7, .72), shade(ST, 1.05))] + crown(-.78, .78, -.78, .78, 4.85, n=4) + spire(0, 0, .74, 4.95, 6.7, SLATE, 9)
    for x, z in ((-1.35, 1.35), (1.35, 1.35), (1.35, -1.35), (-1.35, -1.35)): o += [lathe((x, 0, z), [(.52, 0), (.44, .4), (.42, 3.5), (.52, 3.7), (.52, 3.95), (0, 3.95)], ST, 8, 20, wob=0.), lathe((x, 3.9, z), [(.60, 0), (.40, .55), (.18, 1.15), (0, 1.55)], SLATE, 4, 16, wob=0.), ball((x, 5.5, z), .08, GOLD, 1, 8)]
    o += [tube((0, .62, 1.0), (0, .62, 1.20), .55, (.06, .05, .05), k=20, mat=2), box((-.55, .3, 1.1), (.55, .62, 1.21), (.06, .05, .05), 2)] + door_((0, .3, 1.22), .92, 1.0) + [box((-.60 - .1 * i, 0, 1.5 + .16 * i), (.60 + .1 * i, .30 - .09 * i, 1.68 + .16 * i), ST, 8) for i in range(3)]
    o += drape((-.72, 2.5, 1.17), .44, 1.5) + drape((.72, 2.5, 1.17), .44, 1.5) + drape((1.17, 2.5, .5), .44, 1.5, "x") + drape((1.17, 2.5, -.5), .44, 1.5, "x") + lit((0, 2.1, 1.17), .36, .62) + lit((1.17, 2.1, 0), .36, .62, "x") + lit((0, 3.9, .74), .30, .6) + lit((.74, 3.9, 0), .30, .6, "x") + drape((.42, 4.5, .74), .3, .9) + drape((-.42, 4.5, .74), .3, .9)
    o += pennon((0, 6.6, 0), 1.2, .9) + brazier_((-.95, 0, 1.85), 1.1) + brazier_((.95, 0, 1.85), 1.1)
    return o + rocks((0, 0, 0), (1.9, 1.9, .14), 12, seed=91) + honour(t, [(2.1, .9, 2.6), (-2.1, 1.2, 2.6)]), []


def wall(_=0):
    o = []; P = G.TILED["wall"]
    for k in (-1, 0, 1):
        X = k * P; o += [box((X - P / 2, 0, -.26), (X + P / 2, 1.75, .22), (.42, .41, .42), 8), box((X - P / 2, 1.70, -.34), (X + P / 2, 1.84, .30), (.34, .33, .34), 8)] + [box((X - P / 2 + .5 * i + .06, 1.84, .14), (X - P / 2 + .5 * i + .34, 2.14, .30), (.44, .43, .44), 8) for i in range(8)]
        o += [spike((X - P / 2 + .5 + i, 1.45, .25), (X - P / 2 + .5 + i, 1.95, .70), .07, COAL, 3) for i in range(4)] + [cloth((X - .9, 1.62, .27), (X - .35, 1.62, .27), (0, -1.05, 0), WAR, 4, .0)] + [plank((X - .625 + .12 * s, 1.45, .32), (X - .625 + .12 * s - .06, .80, .32), .06, .012, (.75, .74, .72), (0, 0, 1)) for s in (-1, 0, 1)] + skull((X + 1.1, 1.20, .32), .17) + rocks((X, 0, .35), (P / 2, .10, .16), 7, (.40, .40, .41), 17)
    return o, []


def walltower(_=0):
    o = [box((-.72, 0, -.72), (.72, .4, .72), (.36, .36, .37)), box((-.60, .4, -.60), (.60, 2.75, .60), (.44, .43, .44))] + crown(-.70, .70, -.70, .70, 2.92, (.42, .41, .42)) + [spike((x * .7, 2.9, z * .7), (x * .95, 3.65, z * .95), .09, COAL, 3) for x in (-1, 1) for z in (-1, 1)] + orc_flag((0, 2.9, 0), 1.7, .8) + skull((0, 2.15, .72), .26) + [cloth((-.28, 1.75, .64), (.28, 1.75, .64), (0, -1.1, 0), WAR, 4, 0.), cloth((.64, 2.2, .28), (.64, 2.2, -.28), (0, -1.3, 0), WAR, 4, 0.)]
    return o + rocks((0, 0, 0), (.9, .9, .2), 8, (.40, .40, .41), 18), []


def gate(_=0, broken=False):
    o = []
    for s in (-1, 1): x = s * 1.62; h = 2.7 if not (broken and s > 0) else 1.5; o += [box((x - .58, 0, -.58), (x + .58, .4, .58), (.36, .36, .37)), box((x - .50, .4, -.50), (x + .50, h, .50), (.44, .43, .44))] + (crown(x - .58, x + .58, -.58, .58, h + .14, (.42, .41, .42)) + [spike((x + a * .5, h + .1, b * .5), (x + a * .72, h + .75, b * .72), .08, COAL, 3) for a in (-1, 1) for b in (-1, 1)] + [cloth((x - .26, 2.2, .54), (x + .26, 2.2, .54), (0, -1.25, 0), WAR, 4, 0.)] if not (broken and s > 0) else rocks((x, 1.4, 0), (.4, .4, .2), 5, (.42, .41, .42), 5))
    if broken: return o + [beam((-1.1, 2.3, 0), (.2, .9, .4), .11, COAL), plank((-.8, .06, .8), (.4, .10, 1.3), .5, .08, TIM), plank((.1, .06, .3), (.9, .5, .8), .42, .08, TIM)] + rocks((.3, 0, .2), (1.1, .7, .24), 16, (.42, .41, .42), 88), []
    o += [box((-1.15, 2.05, -.42), (1.15, 2.60, .42), (.42, .41, .42))] + crown(-1.10, 1.10, -.44, .44, 2.72, (.44, .43, .44), 6) + [plank((x, 0, .22), (x, 2.05, .22), .25, .12, shade(TIM, .75 + .12 * (i % 3)), (0, 0, 1)) for i, x in enumerate(np.arange(-.99, 1.05, .283))] + [plank((-1.1, y, .32), (1.1, y, .32), .14, .05, IRN, (0, 0, 1)) for y in (.45, 1.35)] + [spike((x, y, .34), (x, y, .52), .05) for x in (-.8, -.4, 0, .4, .8) for y in (.45, 1.35)] + skull((0, 2.35, .58), .34, (1., .36, .10)) + orc_flag((-1.62, 2.7, 0), 1.6, .8) + orc_flag((1.62, 2.7, 0), 1.6, .8)
    return o + brazier_((-.85, 0, 1.05), 1.1) + brazier_((.95, 0, 1.05), 1.1), []


def bridge(_=0):
    """Lies along z, over a river that runs along x."""
    o = []; Lz, W = 2.9, 1.05; y = lambda z: .10 + .42 * np.cos(z / Lz * np.pi / 2) ** 1.0
    Zs = np.linspace(-Lz, Lz, 25)
    for i, (a, b) in enumerate(zip(Zs, Zs[1:])): o.append(plank((0, y(a), a), (0, y(b), b), W * 2, .12, shade((.55, .53, .50), .92 + .08 * (i % 2)), (0, 1, 0))); o[-1]["mat"] = 8
    for s in (-1, 1):
        for a, b in zip(Zs, Zs[1:]): o.append(box((s * W - .10, min(y(a), y(b)) - (.55 if abs(a) > 1.1 else .22), a), (s * W + .10, max(y(a), y(b)) + .34, b + .01), shade(ST, .9), 8))
        o += [box((s * W - .17, 0, z - .17), (s * W + .17, y(z) + .55, z + .17), ST) for z in (-Lz, 0, Lz)] + [ball((s * W, y(z) + .66, z), .15, shade(ST, .95), 5, 9) for z in (-Lz, 0, Lz)]
    return o + rocks((0, 0, Lz + .1), (1.4, .2, .18), 8, (.5, .5, .5), 3) + rocks((0, 0, -Lz - .1), (1.4, .2, .18), 8, (.5, .5, .5), 4), []


def rubble(_=0): return rocks((0, 0, 0), (2.1, 1.9, .55), 46, (.42, .41, .42), 7) + [beam((-1.2, .2, .8), (.3, .9, 1.3), .10, COAL), beam((.9, .1, -.2), (1.9, .8, .7), .10, COAL), beam((-.5, .5, -.9), (-1.6, 1.2, -.1), .09, COAL), plank((.2, .6, .4), (1.1, .9, 1.0), .5, .07, TIM)], []
def flag_h(_=0): return pennon((0, 0, 0), 1.9, .95), []


def peak(seed, h, r, snow=True, col=(.46, .47, .50), fire=False, zoom=1., moss=False):
    """A mountain: ridges cut by water, snow above and on the flat parts."""
    def f():
        r_ = np.random.default_rng(seed); K = 130; u = np.linspace(-1, 1, K); X, Z_ = np.meshgrid(u, u); H = np.zeros((K, K))
        for i in range(5 if h < 3 else 7):
            x, z = r_.uniform(-.42, .42, 2) * (i > 0); k = r_.uniform(.45, .85) if i else 1.; d = np.hypot((X - x) * r_.uniform(.9, 1.3), Z_ - z) * zoom; H = np.maximum(H, k * np.clip(1 - d / (.46 + .40 * k), 0, 1) ** 1.15)
        nz = np.zeros((K, K))
        for s, a in ((14, 1.), (7, .55), (3.2, .28), (1.4, .13)): q = gf(r_.standard_normal((K, K)), s); q /= np.abs(q).max(); nz += a * (1 - 2 * np.abs(q)) if s > 2 else a * q
        H = H * (1 + .36 * nz) ; H = np.clip(H - .035, 0, None); H *= h / H.max(); Y = H - .04
        v = np.dstack([X * r, Y, Z_ * r]); gy, gx = np.gradient(Y, 2 * r / (K - 1)); N = np.dstack([-gx, np.ones_like(Y), -gy]); N /= np.linalg.norm(N, axis=2, keepdims=True)
        ix = [q for i in range(K - 1) for j in range(K - 1) if max(H[i, j], H[i + 1, j], H[i, j + 1], H[i + 1, j + 1]) > 0 for q in ((i * K + j, (i + 1) * K + j, i * K + j + 1), (i * K + j + 1, (i + 1) * K + j, (i + 1) * K + j + 1))]
        C = np.ones((K, K, 4)); C[..., :3] = np.array(col) * (.82 + .30 * np.clip(nz, -1, 1))[..., None]
        if snow: w = np.clip((N[..., 1] - .74 + .34 * H / h + .14 * nz) * 6., 0, 1)[..., None]; C[..., :3] = C[..., :3] * (1 - w) + np.array([.80, .86, .97]) * w
        if moss: w = np.clip((N[..., 1] - .62 + .25 * nz) * 4, 0, 1)[..., None] * .8; C[..., :3] = C[..., :3] * (1 - w) + np.array([.20, .29, .13]) * w
        o = part(v.reshape(-1, 3), N.reshape(-1, 3), ix, col, 10); o["col"] = C.reshape(-1, 4).astype("f4"); o = [o]
        if fire: o += [tube((x, .95 * h * k, z), (x * 1.5 + .1, .25 * h, z + r * .35), .05, FIRE, .03, 6, 2) for x, z, k in ((.05, .25, .8), (-.2, .3, .6))]
        return o, [(0, h, 0)] if fire else []
    return f


def isle(seed, h, r): 
    def f(): a, _t = peak(seed, h, r, False, (.42, .40, .38), moss=True)(); r_ = np.random.default_rng(seed); return a + rocks((0, 0, 0), (r * .8, r * .8, .28), 14, (.45, .42, .38), seed), []
    return f


tiers = lambda n, f, p: {n + s: ((lambda f=f, i=i: f(i)), p * (1 + .05 * i)) for i, s in enumerate(("", "_2", "_3"))}
L = {**tiers("house", house, 44), **tiers("goldmine", mine, 42), **tiers("farm", farm, 50), **tiers("lumberyard", lumber, 43), **tiers("quarry", quarry, 42), **tiers("barracks", barracks, 46), **tiers("archery", archery, 44), **tiers("siegeyard", siegeyard, 45), **tiers("smithy", smithy, 46), **tiers("tower", tower, 46), **tiers("camp", camp, 56), **tiers("humanhall", hall, 62), "market": (market, 50),
     "wall": (wall, 40), "walltower": (walltower, 42), "gate": (gate, 44), "gate_broken": (lambda: gate(0, True), 44), "bridge": (bridge, 62), "rubble": (rubble, 56), "flag_human": (flag_h, 38), "flag_orc": (lambda: (orc_flag((0, 0, 0), 1.9, .95), []), 38)}
ROCKS = {"peak_a": (peak(3, 4.6, 3.6), 62), "peak_b": (peak(8, 3.8, 3.9), 62), "peak_c": (peak(14, 5.2, 3.5), 62), "isle_a": (isle(5, 1.5, 1.9), 60), "isle_b": (isle(9, 2.3, 1.7), 60), "isle_c": (isle(21, 1.0, 1.5), 60), "ash_a": (peak(31, 3.4, 3.2, False, (.24, .21, .20), True), 60), "ash_b": (peak(36, 2.6, 3.2, False, (.22, .20, .20)), 60), "ash_c": (peak(44, 4.2, 3.0, False, (.25, .21, .20), True), 60)}
if __name__ == "__main__":
    only = [a for a in sys.argv[1:] if a != "--test"]; test = "--test" in sys.argv
    if not only or any(k in L for k in only): run(L, test, only, .42, "/tmp/look/hum.png")
    if not only or any(k in ROCKS for k in only): run(ROCKS, test, only, 0., "/tmp/look/rim.png")
