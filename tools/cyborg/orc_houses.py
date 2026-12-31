"""Buildings of the orcs of RIZHON: ash-grey hides and stone, iron spikes, tusks and skulls, red war paint. All made here from simple solids.
xvfb-run -a python3 tools/cyborg/orc_houses.py [--test] [name ...]"""
import gob_houses as G
from gob_houses import *
ASH, COAL, STONE, BONE, IRN, PELT, PELT2, WAR = (.46, .46, .47), (.23, .21, .20), (.40, .41, .43), (.80, .76, .65), (.36, .38, .42), (.50, .48, .46), (.36, .35, .35), (.58, .08, .06)
EMBER = (1., .36, .10)
turn = lambda P, a, at=(0, 0, 0), s=1.: [dict(q, v=((np.asarray(q["v"]) * s) @ np.array([[np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]]) + A(*at)).astype("f4"), n=np.asarray(q["n"]) @ np.array([[np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]])) for q in P]


def spike(p, q, r=.07, col=IRN, mat=1): return tube(p, q, r, col, .006, 8, mat)


def tusk(p, side, h, r=.12, lean=.5, z=0.):
    """A curved tooth of some very big animal."""
    P = [A(*p) + A(side * lean * np.sin(t) * h * .55, h * np.sin(t * .92), z * t) for t in np.linspace(0, 1.75, 9)]; k = np.linspace(1, .08, 9)
    return [tube(a, b, r * u, BONE, r * w, 10, 4) for a, b, u, w in zip(P, P[1:], k, k[1:])]


def skull(c, s=.3, eyes=None, horns=True):
    c = A(*c); o = [ball(c, s, BONE, 4, 16, (1, .92, .9)), ball(c + A(0, -s * .62, s * .30), s * .62, tuple(np.array(BONE) * .93), 4, 12, (.95, .62, .8))]
    for k in (-1, 1):
        o += [ball(c + A(k * s * .40, -s * .06, s * .76), s * .25, (.06, .04, .04), 4, 9), ball(c + A(k * s * .40, -s * .06, s * .90), s * .12, eyes or (.06, .04, .04), 2 if eyes else 4, 7), spike(c + A(k * s * .34, -s * .95, s * .66), c + A(k * s * .42, -s * .42, s * 1.0), s * .11, BONE, 4)]
        if horns: o += [tube(c + A(k * s * .75, s * .35, 0), c + A(k * s * 1.45, s * .60, 0), s * .24, COAL, s * .17, 9, 4), tube(c + A(k * s * 1.45, s * .60, 0), c + A(k * s * 1.75, s * 1.45, s * .1), s * .17, COAL, .01, 9, 4)]
    o += [plank(c + A(k * s * .10, s * .06, s * .98), c + A(k * s * .74, s * .36, s * .72), s * .20, s * .16, BONE, (0, .4, 1)) for k in (-1, 1)]                      # an angry brow
    return o + [ball(c + A(0, -s * .32, s * .88), s * .10, (.08, .05, .05), 4, 6)] + [plank(c + A(k * s * .16, -s * .95, s * .74), c + A(k * s * .16, -s * .72, s * .78), s * .11, .02, (.9, .87, .76), (0, 0, 1)) for k in (-1, 0, 1)]


def flag(p, h, w=.8):
    """Grey cloth with three red claw marks."""
    p = A(*p); y = h * .97; o = [beam(p, p + A(0, h, 0), .05, COAL), spike(p + A(0, h, 0), p + A(0, h + .28, 0), .06)]; a = p + A(.05, y, 0); b = p + A(w, y - .05, .05); o.append(cloth(a, b, (0, -w * .66, 0), ASH, 6, .05))
    for i in range(3): x = w * (.30 + .21 * i); o.append(plank(a + A(x + .05, -w * .10, .11), a + A(x - .07, -w * .55, .13), .075, .012, WAR, (0, 0, 1)))
    return o


def hang(p, w, h):
    p = A(*p); o = [cloth(p + A(-w / 2, 0, 0), p + A(w / 2, 0, 0), (0, -h, .02), ASH, 4, .02), beam(p + A(-w * .62, .02, .01), p + A(w * .62, .02, .01), .03, COAL)]
    return o + [plank(p + A((i - 1) * w * .24 + .03, -h * .18, .07), p + A((i - 1) * w * .24 - .03, -h * .80, .08), w * .11, .012, WAR, (0, 0, 1)) for i in range(3)]


def fence(x0, x1, z, n, h=.62, seed=1):
    r_ = np.random.default_rng(seed); o = [beam((x0, h * .45, z), (x1, h * .5, z), .04, COAL)]
    for i in range(n): x = x0 + (x1 - x0) * i / (n - 1); k = r_.uniform(.85, 1.25); l = r_.uniform(-.12, .12); o += [tube((x, 0, z), (x + l, h * k, z + .08), .065, COAL, .055, 7, 3), tube((x + l, h * k, z + .08), (x + l * 1.3, h * k + .20, z + .11), .055, (.55, .47, .38), .005, 7, 3)]
    return o


def brazier(p, s=1.): p = A(*p); return [beam(p, p + A(0, .55 * s, 0), .05 * s, IRN), tube(p + A(0, .50 * s, 0), p + A(0, .72 * s, 0), .10 * s, IRN, .24 * s, 12)] + [tube(p + A(x * s, .68 * s, z * s), p + A(x * 1.6 * s, (.68 + h) * s, z * s), r * s, c, .008, 8, 2) for x, z, h, r, c in ((-.09, 0, .30, .10, EMBER), (.10, -.02, .36, .10, EMBER), (0, -.03, .52, .12, (1., .48, .12)), (.01, .07, .30, .08, (1., .80, .35)))]


def yurt(r=1.0, h=.85, top=2.0, seed=1, n=12, col=PELT, mark=True, red=True):
    """A round tent of hides on poles that stick out of the top."""
    r_ = np.random.default_rng(seed); o = [lathe((0, 0, 0), [(r * 1.03, 0), (r, h * .5), (r * 1.02, h)], col, 7, 32, wob=.02, seed=seed)]; prof = [(r * 1.16, h - .06), (r * .98, h + .12), (r * .60, h + (top - h) * .55), (r * .26, top), (r * .16, top + .02)]; f = lathe((0, 0, 0), prof, PELT2, 7, n * 2, wob=.03, seed=seed + 1); o.append(f)
    if red: c = np.tile(np.array([*PELT2, 1.], "f4"), (len(f["v"]), 1)); c[[i for i in range(len(c)) if ((i % (n * 2 + 1)) // 2) % 3 == 1]] = (*(np.array(WAR) * .85), 1.); f["col"] = c          # every third hide is painted red
    for i in range(n):
        t = 2 * np.pi * (i + .5) / n; d = A(np.cos(t), 0, np.sin(t)); o += [beam(d * r * 1.17 + A(0, h - .10, 0), d * r * .27 + A(0, top + .02, 0), .03, COAL), beam(d * r * .27 + A(0, top, 0), -d * r * .20 + A(0, top + r_.uniform(.30, .55), 0), .032, COAL)]
    if mark:                                                                                # a red saw-tooth line under the eaves
        for i in range(26): t = 2 * np.pi * i / 26; u = t + np.pi / 26; w = t + 2 * np.pi / 26; q = lambda a, y, k=1.045: (np.cos(a) * r * k, y, np.sin(a) * r * k); o += [plank(q(t, h * .30), q(u, h * .72), .075, .03, WAR, (np.cos(t), 0, np.sin(t))), plank(q(u, h * .72), q(w, h * .30), .075, .03, WAR, (np.cos(t), 0, np.sin(t)))]
    return o


def flap(z, w=.56, h=.86, x=0.): return [cloth((x - w / 2, h, z + .05), (x + w / 2, h, z + .05), (0, -h * .98, .10), (.20, .13, .12), 5, .03), tube((x - w * .55, 0, z + .02), (x + w * .55, .0, z + .02), .03, COAL)] + tusk((x - w * .72, 0, z + .08), 1, 1.05, .10, .55) + tusk((x + w * .72, 0, z + .08), -1, 1.05, .10, .55)


def meat(x, z, w=1.2):
    o = [beam((x - w / 2, 0, z), (x - w / 2, 1.05, z), .045, COAL), beam((x + w / 2, 0, z), (x + w / 2, 1.05, z), .045, COAL), beam((x - w * .6, 1.02, z), (x + w * .6, 1.05, z), .035, COAL)]
    for i in range(3): p = A(x - w * .3 + i * w * .3, 1.0, z); o += [beam(p, p - A(0, .18, 0), .012, ROPE), ball(p - A(0, .38, 0), .15, (.50, .17, .13), 4, 10, (1, 1.5, .8)), beam(p - A(0, .58, 0), p - A(0, .74, 0), .035, BONE)]
    return o


def hut(_=0): return yurt(.98, .82, 1.75, 2) + flap(.98) + skull((0, 1.22, 1.02), .22) + fence(-1.45, -.95, .95, 4) + rocks((0, 0, 0), (1.2, 1.0, .16), 7, seed=5) + [spike((1.05, 0, .75), (1.42, .85, 1.05), .06, COAL, 3), spike((1.18, 0, .45), (1.60, .75, .70), .06, COAL, 3)], [(0, 2.05, 0)]


def farm(_=0):
    o = turn(yurt(1.05, .90, 1.95, 3) + flap(1.05), 0, (-1.0, 0, -.55)) + turn(yurt(.72, .70, 1.45, 5, 9, PELT2, False), 0, (.65, 0, -.95)) + skull((-1.0, 1.36, .52), .22); r_ = np.random.default_rng(6)
    o += [lathe((1.45, 0, .55), [(1.0, 0), (.95, .08), (.5, .14), (0, .15)], (.22, .18, .16), 5, 22, seed=9, sq=(1.05, .62))] + [ball((1.45 + np.cos(t) * q, .19, .55 + np.sin(t) * q * .6), r_.uniform(.10, .16), ((.62, .20, .10), (.70, .32, .12), (.55, .14, .12))[i % 3], 4, 10, (1.15, .8, 1.1)) for i, (t, q) in enumerate(zip(np.arange(15) * 2.4, np.sqrt(np.arange(15) / 15) * .82))]
    return o + fence(.35, 2.65, 1.30, 11, .42, 7) + meat(-.55, 1.15, 1.15) + flag((-2.15, 0, .35), 1.9, .66) + rocks((-1, 0, -.4), (1.35, 1.1, .16), 7, seed=11), [(-1.0, 2.2, -.55)]


def mill(_=0):
    o = [lathe((0, 0, 0), [(1.18, 0), (1.10, .5), (.92, 1.3), (.84, 2.0), (.95, 2.12), (.95, 2.32), (.80, 2.32), (.80, 2.1), (0, 2.1)], STONE, 5, 11, wob=.03, seed=12)] + turn(yurt(.72, .30, 1.15, 13, 10, PELT2, False), 0, (0, 2.1, 0)) + door((0, 0, 1.10), .62, .95, 0, COAL) + tusk((-.50, 0, 1.18), 1, 1.15, .10, .5) + tusk((.50, 0, 1.18), -1, 1.15, .10, .5)
    c = A(0, 2.05, 1.12); o += [tube(c - A(0, 0, .9), c + A(0, 0, .14), .09, IRN)] + skull(c + A(0, .02, .20), .20, EMBER, False)
    for i in range(4):
        t = i * np.pi / 2 + .5; d = A(np.cos(t), np.sin(t), 0); s = A(-d[1], d[0], 0); o += [beam(c, c + d * 1.70, .05, COAL), cloth(c + d * .40, c + d * 1.55, s * .48, (ASH, WAR)[i % 2], 5, .04), spike(c + d * 1.68, c + d * 2.0, .06)]
    return o + rocks((0, 0, 0), (1.45, 1.25, .24), 11, seed=8) + flag((1.65, 0, .55), 1.9, .66) + keg((-1.45, 0, .85), .18, .38, COAL), []


def market(_=0):
    o = []
    for x, z, k in ((-1.55, .15, 0), (0, .45, 1), (1.55, .10, 2)):
        for s in (-1, 1): o += [beam((x + s * .70, 0, z + .60), (x + s * .66, 1.05, z + .55), .055, COAL), beam((x + s * .70, 0, z - .45), (x + s * .66, 1.50, z - .45), .055, COAL), spike((x + s * .66, 1.05, z + .55), (x + s * .72, 1.35, z + .62), .05)]
        o += [cloth((x - .84, 1.56, z - .55), (x + .84, 1.52, z - .55), (0, -.52, 1.38), (PELT, PELT2, PELT)[k], 10, .10, WAR if k == 1 else COAL), plank((x - .64, .48, z + .46), (x + .64, .50, z + .46), .44, .08, COAL)]
        for i in range(5): p = (x - .48 + i * .24, .62, z + .48); o += [ball(p, .11, (.52, .16, .12), 4, 8, (1, .8, 1))] if k == 0 else [spike(p, A(*p) + A(.05, .34, .02), .04)] if k == 1 else skull(p, .10, None, False)
    o += [tube((0, 0, -1.15), (0, 2.45, -1.15), .13, COAL, .10, 9, 3)] + skull((0, 1.15, -1.0), .22, None, False) + skull((0, 1.70, -1.0), .26, None, False) + skull((0, 2.42, -1.02), .40, EMBER) + tusk((-.45, 0, -1.15), -1, 1.5, .12, .5) + tusk((.45, 0, -1.15), 1, 1.5, .12, .5)
    return o + brazier((-2.45, 0, .85)) + brazier((2.40, 0, .85)) + flag((-2.35, 0, -.35), 2.2, .72) + flag((1.95, 0, -.75), 2.35, .72) + keg((.85, 0, 1.25), .16, .34, COAL), []


def barracks(_=0):
    L_ = 1.75; w = .95; y0 = 1.15; yr = 2.25; o = []
    for i in range(9): x = -L_ + (i + .5) * 2 * L_ / 9; o.append(plank((x, 0, w), (x, y0 + .05, w), 2 * L_ / 9 * .95, .10, tuple(np.array(COAL) * (.85 + .12 * (i % 3))), (0, 0, 1)))
    for i in range(6): z = -w + (i + .5) * 2 * w / 6; o += [plank((s * L_, 0, z), (s * L_, y0 + (yr - y0) * (1 - abs(z) / w) * .9, z), 2 * w / 6 * .95, .10, tuple(np.array(COAL) * (.85 + .12 * (i % 3))), (1, 0, 0)) for s in (-1, 1)]
    for i in range(8):                                                                     # iron plates on the roof
        for j in range(3): x = -L_ - .1 + (i + .5) * (2 * L_ + .2) / 8; a, b = j / 3, (j + 1.12) / 3; P = lambda u: A(x, yr + .06 - (yr - y0 + .10) * u - .02 * j, (w + .22) * u); o.append(plank(P(a), P(b), (2 * L_ + .2) / 8 * .96, .05, tuple(np.array((PELT2, IRN, WAR)[(i * 2 + j) % 3]) * (.88 + .08 * ((i + j) % 3))), (0, 1, .8))); o[-1]["mat"] = 7 if (i * 2 + j) % 3 != 1 else 1
    o += [plank((-L_ - .15, yr + .02, -.12), (L_ + .15, yr + .02, -.12), .25, .10, COAL), plank((-L_ - .1, y0 + .55, -w * .7), (L_ + .1, y0 + .55, -w * .7), 1.3, .06, PELT2, (0, 1, -.8))]
    for i in range(7): x = -L_ + .1 + i * (2 * L_ - .2) / 6; o.append(spike((x, yr, -.05), (x + .03, yr + .62 - .06 * abs(i - 3), .05), .09, BONE if i % 2 else IRN, 4 if i % 2 else 1))
    o += door((0, 0, w + .06), .86, 1.0, 0, (.30, .22, .18)) + skull((0, 1.42, w + .30), .32, EMBER) + hang((-1.12, 1.12, w + .10), .50, .85) + hang((1.12, 1.12, w + .10), .50, .85) + tusk((-.62, 0, w + .15), 1, 1.15, .12, .35) + tusk((.62, 0, w + .15), -1, 1.15, .12, .35)
    for x in (2.35, 2.75): o += [beam((x, 0, .9), (x, 1.0, .9), .05, COAL), beam((x - .22, .72, .9), (x + .22, .74, .9), .04, COAL), ball((x, 1.08, .9), .14, (.62, .50, .34), 3, 9), tube((x, .32, .9), (x, .88, .9), .13, (.62, .50, .34), k=9, mat=3)]
    return o + flag((-2.35, 0, .55), 2.5, .85) + brazier((-1.75, 0, 1.45)) + brazier((1.75, 0, 1.45)) + fence(-3.0, -2.55, .95, 4) + rocks((0, 0, -.1), (2.0, 1.2, .18), 10, seed=21), [(.9, 2.3, -.2)]


def tower(_=0):
    o = [lathe((0, 0, 0), [(.80, 0), (.72, .35), (.62, 1.4), (.60, 2.55), (.78, 2.75), (.80, 3.02), (0, 3.02)], STONE, 5, 10, wob=.03, seed=31)] + door((0, 0, .72), .42, .72, 0, COAL) + hang((0, 2.35, .66), .44, 1.0) + skull((0, 2.68, .80), .24, EMBER)
    for i in range(9): t = i * 2 * np.pi / 9 + .2; d = A(np.cos(t), 0, np.sin(t)); o += [spike(d * .74 + A(0, 2.80, 0), d * 1.18 + A(0, 3.42, 0), .085, COAL, 3)]
    for i in range(4): t = i * np.pi / 2 + .78; d = A(np.cos(t), 0, np.sin(t)); o += [beam(d * .58 + A(0, 3.0, 0), d * .50 + A(0, 3.95, 0), .05, COAL)]
    o += turn(yurt(.62, .10, .95, 33, 9, PELT2, False), 0, (0, 3.80, 0)) + brazier((0, 3.02, .30), .8); return o + rocks((0, 0, 0), (.95, .85, .26), 9, seed=35) + fence(.55, 1.05, .75, 4, .5), []


def mine(_=0):
    o = [lathe((0, 0, -1.05), [(1.75, 0), (1.55, .7), (1.15, 1.35), (.55, 1.85), (0, 1.95)], tuple(np.array(STONE) * .8), 5, 9, wob=.12, seed=43)] + rocks((0, 0, -.2), (1.8, .8, .50), 13, (.36, .37, .39), 42)
    c = A(0, 1.02, .22); o += [ball(c, .86, BONE, 4, 22, (1, .88, .75))] + [ball(c + A(k * .34, .06, .52), .24, (.06, .03, .03), 4, 12) for k in (-1, 1)] + [ball(c + A(k * .34, .04, .66), .10, EMBER, 2, 9) for k in (-1, 1)] + [ball(c + A(0, -.22, .64), .10, (.08, .05, .05), 4, 8)]       # the way in is a mouth
    o += [tube((0, .34, .35), (0, .34, .90), .46, (.05, .03, .03), k=18, mat=2), tube((0, .20, .90), (0, .20, .915), .26, (.60, .20, .06), k=14, mat=2)] + [spike((x, .82 - .5 * x * x, .92), (x * 1.02, .52 - .3 * abs(x), 1.0), .075, (.88, .85, .74), 4) for x in (-.36, -.18, 0, .18, .36)] + tusk((-.62, 0, .82), -1, 1.0, .14, .5) + tusk((.62, 0, .82), 1, 1.0, .14, .5)
    for k in (-1, 1): o += [tube(c + A(k * .70, .42, 0), c + A(k * 1.25, .62, 0), .20, COAL, .15, 10, 4), tube(c + A(k * 1.25, .62, 0), c + A(k * 1.45, 1.30, .1), .15, COAL, .01, 10, 4)]
    q = A(.05, .20, 1.55); o += [beam((-.17, .03, .9), (-.15, .03, 2.0), .03, IRN), beam((.20, .03, .9), (.25, .03, 2.0), .03, IRN), plank(q + A(-.28, .12, 0), q + A(.28, .12, 0), .42, .30, COAL)] + coins_(q + A(0, .30, 0), 12)
    return o + flag((-1.85, 0, .55), 2.1, .75) + brazier((1.45, 0, .95)) + [spike((1.75, 0, .3), (2.05, .9, .5), .07, COAL, 3), spike((-1.45, 0, .95), (-1.8, .8, 1.25), .07, COAL, 3)], []


def coins_(c, n):
    r_ = np.random.default_rng(3); return [ball(c + A(r_.uniform(-.2, .2), r_.uniform(0, .08), r_.uniform(-.14, .14)), .09, GOLD, 1, 7) for _ in range(n)]


def axe(p, h, tilt=.25):
    p = A(*p); q = p + A(-h * np.sin(tilt), h * np.cos(tilt), 0); u = (q - p) / h; s = A(u[1], -u[0], 0); o = [beam(p, q, .06, WOOD)]
    for k in (-1, 1): e = q - u * h * .12; o += [plank(e + s * k * .05, e + s * k * .26, .30, .06, IRN, (0, 0, 1)), plank(e + s * k * .24, e + s * k * .46, .62, .035, (.62, .64, .68), (0, 0, 1)), plank(e + s * k * .44, e + s * k * .50, .66, .012, WAR, (0, 0, 1))]
    return o


def lumber(_=0):
    o = turn(yurt(.95, .80, 1.75, 41, 11), 0, (.95, 0, -.45)) + turn(flap(.95), 0, (.95, 0, -.45)) + skull((.95, 1.20, .52), .20); r_ = np.random.default_rng(4)
    for i, (x, y) in enumerate(((0, 0), (1, 0), (2, 0), (3, 0), (.5, 1), (1.5, 1), (2.5, 1), (1, 2), (2, 2))): p = A(-2.15 + x * .37, .18 + y * .31, -.75); o += [tube(p, p + A(.04, 0, 1.75), .18, tuple(np.array((.33, .27, .23)) * r_.uniform(.8, 1.1)), k=10, mat=3), tube(p + A(.04, 0, 1.75), p + A(.04, 0, 1.77), .15, (.70, .56, .40), k=10, mat=4)]
    o += [beam((-2.42, 0, .85), (-2.45, 1.2, .85), .06, COAL), beam((-.72, 0, .85), (-.70, 1.2, .85), .06, COAL), tube((-.35, 0, 1.45), (-.35, .42, 1.45), .26, (.36, .28, .22), .24, 12, 3), tube((-.35, .42, 1.45), (-.35, .44, 1.45), .22, (.70, .56, .40), k=12, mat=4)] + axe((-.35, .42, 1.45), 1.25, .55)
    return o + flag((2.15, 0, .15), 2.2, .75) + fence(1.55, 2.35, .85, 5, .5, 9) + rocks((.9, 0, -.4), (1.2, 1.0, .16), 6, seed=12), [(.95, 2.0, -.45)]


def quarry(_=0):
    o = rocks((-.25, 0, -.75), (1.6, .5, .95), 11, (.44, .45, .48), 51) + rocks((0, 0, .65), (1.9, .5, .28), 15, (.50, .51, .54), 52); p = A(.95, 0, .05)
    o += [beam(p + A(-.55, 0, .35), p + A(0, 2.35, 0), .09, COAL), beam(p + A(.55, 0, .35), p + A(0, 2.35, 0), .09, COAL), beam(p + A(0, 0, -.7), p + A(0, 2.35, 0), .09, COAL), beam(p + A(.75, 2.05, -.1), p + A(-1.45, 2.65, .25), .085, COAL)] + [ring(p + A(-1.38, 2.62, .24), p + A(-1.38, 1.62, .30), t, .055, IRN) for t in np.linspace(0, 1, 9)]
    o += skull(p + A(-1.38, 1.28, .32), .36, None, False) + [lathe(tuple(p + A(.72, 1.55, -.1)), [(.20, 0), (.26, .2), (.2, .42), (0, .46)], IRN, 1, 10, seed=3), beam(p + A(.72, 2.0, -.1), p + A(.72, 1.95, -.1), .03, ROPE)]
    return o + turn(yurt(.66, .58, 1.25, 55, 9, PELT2), 0, (-1.65, 0, .25)) + flag((1.85, 0, .45), 2.1, .72) + fence(1.35, 2.2, 1.05, 5, .5, 5) + tusk((-2.4, 0, .6), -1, 1.0, .11, .4), [(-1.65, 1.5, .25)]


def hall(_=0):
    """A keep of grey rock with a crown of tusks. A skull as big as a house looks over the door."""
    o = [lathe((0, 0, -.2), [(2.55, 0), (2.40, .5), (2.15, 1.6), (2.05, 2.5), (2.25, 2.75), (2.25, 3.05), (0, 3.05)], STONE, 5, 12, wob=.02, seed=61, sq=(1.05, .74)), lathe((0, 3.0, -.3), [(1.45, 0), (1.32, 1.1), (1.28, 1.9), (1.46, 2.1), (1.46, 2.36), (0, 2.36)], tuple(np.array(STONE) * .92), 5, 10, wob=.02, seed=62, sq=(1.05, .8))]
    for i in range(13): t = np.pi * (-.08 + 1.16 * i / 12); d = A(np.cos(t) * 1.05, 0, np.sin(t) * .74); o.append(spike(d * 2.2 + A(0, 2.85, -.2), d * 2.62 + A(0, 3.75, -.2), .13, COAL if i % 2 else BONE, 3 if i % 2 else 4))
    for i in range(9): t = np.pi * (-.05 + 1.1 * i / 8); d = A(np.cos(t) * 1.05, 0, np.sin(t) * .8); o.append(spike(d * 1.4 + A(0, 5.15, -.3), d * 1.72 + A(0, 6.05, -.3), .12, BONE, 4))
    o += turn(yurt(1.16, .12, 1.75, 65, 14, PELT2, False), 0, (0, 5.3, -.3)) + flag((0, 7.0, -.3), 1.75, 1.15) + tusk((-1.35, 3.0, .55), -1, 2.1, .22, .55) + tusk((1.35, 3.0, .55), 1, 2.1, .22, .55)
    for x, h, s in ((-2.55, 2.9, 71), (2.55, 3.4, 72)): o += [lathe((x, 0, .35), [(.82, 0), (.72, h * .5), (.70, h), (.86, h + .15), (.86, h + .40), (0, h + .40)], tuple(np.array(STONE) * .96), 5, 9, wob=.03, seed=s)] + [spike((x + np.cos(t) * .8, h + .2, .35 + np.sin(t) * .8), (x + np.cos(t) * 1.15, h + .95, .35 + np.sin(t) * 1.15), .09, COAL, 3) for t in np.arange(8) * np.pi / 4] + hang((x, h * .92, 1.13), .66, 1.55) + turn(yurt(.62, .1, 1.2, s, 9, PELT2, False), 0, (x, h + .35, .35)) + window((x, .95, 1.16), .15, 0, EMBER)
    o += skull((0, 2.72, 1.55), .98, EMBER) + [tube((0, .72, 1.42), (0, .72, 1.66), .88, COAL, k=22, mat=3), tube((0, .72, 1.66), (0, .72, 1.69), .72, (.06, .03, .03), k=22, mat=2)] + [beam((x, .10 + abs(x) * .4, 1.74), (x, 1.36 - abs(x) * .4, 1.74), .05, IRN) for x in (-.48, -.24, 0, .24, .48)] + [beam((-.64, y, 1.76), (.64, y, 1.76), .04, IRN) for y in (.42, .98)]
    o += tusk((-1.05, 0, 1.75), 1, 1.75, .20, .40) + tusk((1.05, 0, 1.75), -1, 1.75, .20, .40) + brazier((-1.55, 0, 2.05), 1.5) + brazier((1.55, 0, 2.05), 1.5) + window((-.62, 4.05, .82), .17, -.3, EMBER) + window((.62, 4.05, .82), .17, .3, EMBER) + hang((0, 5.0, .92), .8, 1.1)
    return o + rocks((0, 0, .1), (3.3, 1.8, .34), 24, seed=69) + fence(-4.0, -3.35, 1.2, 5, .8) + fence(3.35, 4.0, 1.2, 5, .8, 3), [(.5, 6.9, -.6), (-2.55, 4.5, .35), (2.55, 5.0, .35)]


L = {"orc_hut": (hut, 40, (260, 220), (115, 155)), "orc_farmhouse": (farm, 38, (300, 230), (145, 165)), "orc_mill": (mill, 40, (280, 280), (125, 205)), "orc_market": (market, 38, (320, 250), (150, 185)), "orc_barracks": (barracks, 40, (360, 260), (165, 185)), "orc_tower": (tower, 40, (200, 320), (80, 245)),
     "orc_mine": (mine, 40, (270, 240), (120, 165)), "orc_lumber": (lumber, 38, (310, 230), (145, 160)), "orc_quarry": (quarry, 38, (310, 240), (140, 170)), "orchall": (hall, 40, (480, 560), (210, 450))}


if __name__ == "__main__":
    a = [x for x in sys.argv[1:] if x != "--test"]; G.run(L, "--test" in sys.argv, a, .8, "/tmp/look/oh.png")
