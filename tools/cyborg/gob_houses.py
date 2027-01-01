"""Buildings of the goblins, all made here from simple solids: mushroom huts, crooked timber, patched hides, scrap.
xvfb-run -a python3 tools/cyborg/gob_houses.py [--test] [name ...]"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build import *
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import hd
from PIL import Image
B = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../assets/buildings/"); Z = 2
WOOD, OLD, STALK, CAP, CAP2, CAP3, SPOT = (.40, .28, .18), (.27, .20, .15), (.60, .54, .42), (.52, .13, .10), (.17, .37, .15), (.34, .46, .17), (.66, .60, .47)
ROCK, EARTH, HIDE, PLUM, ROPE, GLOW, GREEN, GOLD, SCRAP = (.46, .47, .48), (.27, .21, .16), (.34, .42, .22), (.16, .36, .17), (.62, .52, .36), (1., .74, .28), (.55, .95, .40), (.95, .72, .22), (.40, .41, .43)
A = lambda *p: np.array(p, float)
RNG = np.random.default_rng(7)


def beam(p, q, r=.06, col=WOOD, r2=None): return tube(p, q, r, col, r if r2 is None else r2, 7, 3)
def plank(p, q, w, h, col=WOOD, up=(0, 1, 0)):
    """A flat board from p to q: w wide, h thick."""
    p, q = A(*p), A(*q); d = (q - p) / np.linalg.norm(q - p); s = np.cross(d, up); s /= np.linalg.norm(s); u = np.cross(s, d); v, n, ix = [], [], []
    for ax, c, e in ((s, w / 2, u * h / 2), (u, h / 2, s * w / 2)):
        for g in (-1, 1):
            i = len(v); o = ax * g * c
            for a, b in ((p, -1), (p, 1), (q, -1), (q, 1)): v.append(a + o + e * b); n.append(ax * g)
            ix += [(i, i + 1, i + 2), (i + 1, i + 3, i + 2)]
    for c, g in ((p, -1), (q, 1)):
        i = len(v); v += [c + s * a * w / 2 + u * b * h / 2 for a, b in ((-1, -1), (1, -1), (-1, 1), (1, 1))]; n += [d * g] * 4; ix += [(i, i + 1, i + 2), (i + 1, i + 3, i + 2)]
    return part(v, n, ix, col, 3)


def lathe(c, prof, col, mat=4, k=28, lean=(0, 0), wob=.03, seed=1, sq=(1, 1)):
    """prof: [(radius, height)]. A round body that leans and is never quite even."""
    c = A(*c); r_ = np.random.default_rng(seed); ph = r_.random(4) * 6.28; H = max(abs(y) for _, y in prof) or 1; g = np.zeros((len(prof), k + 1, 3)); q = np.array(prof, float)
    for j in range(k + 1):
        t = 2 * np.pi * j / k; w = 1 + wob * (np.sin(2 * t + ph[0]) + .7 * np.sin(3 * t + ph[1]) + .5 * np.sin(5 * t + ph[2]))
        for i, (r, y) in enumerate(q): f = (y / H) ** 1.5 if y > 0 else 0; g[i, j] = c + A(r * w * np.cos(t) * sq[0] + lean[0] * f, y + wob * r * .5 * np.sin(2 * t + ph[3]), r * w * np.sin(t) * sq[1] + lean[1] * f)
    du = np.gradient(g, axis=0); dv = np.empty_like(g); dv[:, 1:-1] = g[:, 2:] - g[:, :-2]; dv[:, 0] = dv[:, -1] = g[:, 1] - g[:, -2]; n = np.cross(du, dv); n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-6); mid = g.mean(1, keepdims=True); s = np.sign(((g - mid) * n).sum(2, keepdims=True)); s[s == 0] = 1
    m, w = g.shape[:2]; out = np.sign((n * (g - g.mean((0, 1)))).sum()) or 1; n = n * out; ix = []
    for i in range(m - 1):
        for j in range(w - 1): a = i * w + j; ix += [(a, a + 1, a + w), (a + 1, a + w + 1, a + w)]
    return part(g.reshape(-1, 3), n.reshape(-1, 3), ix, col, mat)


def cap(c, r, h, col=CAP, seed=1, spots=7, lean=(0, 0), droop=.12):
    """The hat of a mushroom: a ribbed dome with a ragged rim, its gills, and flat pale warts."""
    c = A(*c); r *= .93; r_ = np.random.default_rng(seed + 40); K, M = 96, 22; ph = r_.random(6) * 6.28; v, n, ix, co = [], [], [], []; spots = int(spots * 1.8)
    W = [(r_.uniform(0, 6.28), r_.uniform(.12, 1.3), r_.uniform(.05, .13)) for _ in range(spots)]
    def at(t, e):
        k = 1 + .025 * np.sin(2 * t + ph[0]) + .02 * np.sin(3 * t + ph[1]) + (.030 * np.sin(7 * t + ph[2]) + .018 * np.sin(13 * t + ph[3]) + .012 * np.sin(29 * t + ph[4])) * np.cos(e) ** 1.5; u = max(np.sin(e), 0) ** 1.4
        y = h * (np.sin(e) + .10 * np.sin(e) ** 6) if e >= 0 else r * e * .55 * (1 + .5 * np.sin(5 * t + ph[5]) + .35 * np.sin(17 * t)); return c + A(r * k * max(np.cos(e), 0) ** .72 * np.cos(t) + lean[0] * u, y, r * k * max(np.cos(e), 0) ** .72 * np.sin(t) + lean[1] * u)
    E_ = np.concatenate([[-.24, -.10], np.linspace(0, np.pi / 2, M - 2)]); g = np.array([[at(2 * np.pi * j / K, e) for j in range(K + 1)] for e in E_]); du = np.gradient(g, axis=0); dv = np.empty_like(g); dv[:, 1:-1] = g[:, 2:] - g[:, :-2]; dv[:, 0] = dv[:, -1] = g[:, 1] - g[:, -2]; N = np.cross(dv, du); N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-6); N *= np.sign((N * (g - c + A(0, h * .3, 0))).sum(2, keepdims=True)); N[-1] = (0, 1, 0)
    rib = np.array([.5 + .5 * np.sin(29 * 2 * np.pi * j / K + ph[4]) for j in range(K + 1)]); blot = gf(r_.random((M, K)), (1.4, 2.2), mode="wrap"); blot = (blot - blot.min()) / np.ptp(blot); blot = np.hstack([blot, blot[:, :1]]); up = np.clip(np.sin(np.maximum(E_, 0)), 0, 1)[:, None]
    f = (.62 + .55 * blot) * (.80 + .20 * rib * (1 - up)) * (.72 + .42 * up ** .7); C = np.array(col)[None, None] * f[..., None]; C = C + (np.array((.55, .46, .32)) * .55 - C) * (np.clip(.10 - np.maximum(E_, 0), 0, .1) * 6)[:, None, None]; C = np.dstack([C, np.ones(f.shape)])
    ix = [q for i in range(M - 1) for j in range(K) for q in ((i * (K + 1) + j, i * (K + 1) + j + 1, (i + 1) * (K + 1) + j), (i * (K + 1) + j + 1, (i + 1) * (K + 1) + j + 1, (i + 1) * (K + 1) + j))]; o = part(g.reshape(-1, 3), N.reshape(-1, 3), ix, col, 4); o["col"] = C.reshape(-1, 4).astype("f4"); o = [o]
    o.append(lathe(c, [(r * .97, -.10 * r), (r * .5, .02), (r * .2, .03)], tuple(np.array(STALK) * .55), seed=seed, wob=.025))
    for i, (t, e, z) in enumerate(W):                                                       # a wart lies flat on the skin
        q = at(t, e); d = np.cross(at(t + .03, e) - at(t - .03, e), at(t, e + .03) - at(t, e - .03)); d /= np.linalg.norm(d); d = d if d @ (q - c + A(0, h * .3, 0)) > 0 else -d; o.append(tube(q - d * r * .03, q + d * r * .022, r * z, tuple(np.array(SPOT) * r_.uniform(.75, 1.05)), r * z * .62, 9, 4))
    return o


def stalk(c, r, h, col=STALK, seed=1, lean=(0, 0)): return lathe(c, [(r * 1.25, 0), (r * 1.1, h * .12), (r * .95, h * .4), (r * .9, h * .7), (r * .97, h)], col, seed=seed, lean=lean)


def window(p, r, an=0., col=GLOW, bars=True):
    d = A(np.sin(an), 0, np.cos(an)); a = A(d[2], 0, -d[0]); p = A(*p); o = [tube(p - d * .1, p + d * .035, r * 1.32, OLD, k=16, mat=3), tube(p + d * .03, p + d * .045, r, col, mat=2, k=16)]
    return o + ([tube(p + d * .06 - a * r, p + d * .06 + a * r, r * .13, OLD, k=5, mat=3), tube(p + d * .06 - A(0, r, 0), p + d * .06 + A(0, r, 0), r * .13, OLD, k=5, mat=3)] if bars else [])


def door(p, w, h, an=0., col=WOOD, glow=False):
    d = A(np.sin(an), 0, np.cos(an)); a = A(d[2], 0, -d[0]); p = A(*p); o = []
    for i in range(4): x = (i - 1.5) * w / 4; t = h * (1 - .18 * abs(i - 1.5) / 1.5); o.append(plank(p + a * x + d * .02, p + a * x + d * .02 + A(0, t, 0), w / 4 * .92, .06, tuple(np.array(col) * (.85 + .1 * (i % 3))), d) if not glow else tube(p + a * x + A(0, t * .5, 0), p + a * x + d * .02 + A(0, t * .5, 0), t * .5, GLOW, mat=2))
    return o + [beam(p - a * w * .58, p - a * w * .5 + A(0, h * .95, 0), .055, OLD), beam(p + a * w * .58, p + a * w * .5 + A(0, h * .95, 0), .055, OLD), beam(p - a * w * .72 + A(0, h * .93, 0) + d * .05, p + a * w * .72 + A(0, h * 1.03, 0) + d * .05, .07, OLD), ball(p + a * w * .28 + d * .08 + A(0, h * .5, 0), .035, GOLD, k=6)]


def pipe(p, h, r=.09, bend=.15):
    p = A(*p); m = p + A(bend, h * .55, 0); q = m + A(-bend * .7, h * .45, 0); return [tube(p, m, r, SCRAP, k=10), tube(m, q, r * .95, (.36, .30, .26), k=10), tube(q - A(0, .05, 0), q + A(0, .04, 0), r * 1.35, DARK, k=10), ball(m, r * 1.08, DARK, k=8)], q


def keg(c, r=.16, h=.36, col=(.44, .24, .15)): c = A(*c); return [tube(c, c + A(0, h * .5, 0), r * .86, col, r, 12, 3), tube(c + A(0, h * .5, 0), c + A(0, h, 0), r, col, r * .86, 12, 3)] + [ring(c, c + A(0, h, 0), t, r * 1.02, DARK) for t in (.2, .8)]


def rocks(c, R, n, col=ROCK, seed=3, flat=.7):
    r_ = np.random.default_rng(seed); o = []; c = A(*c)
    for i in range(n): t = r_.uniform(0, 6.28); q = np.sqrt(r_.random()); s = r_.uniform(.45, 1.) * R[2]; o.append(lathe(c + A(np.cos(t) * q * R[0], 0, np.sin(t) * q * R[1]), [(s * 1.05, -.05), (s, s * .35), (s * .72, s * .8), (s * .3, s * 1.05), (0, s * 1.08)], tuple(np.array(col) * r_.uniform(.8, 1.12)), 5, 7, (r_.uniform(-.15, .15), 0), .14, int(r_.integers(1e6)), (1, r_.uniform(.7, 1))))
    return o


def shroom(c, h, r, col=CAP, seed=1): c = A(*c); return [stalk(c, r * .32, h, seed=seed)] + cap(c + A(0, h, 0), r, r * .75, col, seed, 4)


def lantern(p, col=GREEN, s=.10): p = A(*p); return [ball(p, s, col, 2, 8), tube(p + A(0, s * .8, 0), p + A(0, s * 1.5, 0), s * .7, DARK, .01, 8), tube(p - A(0, s * 1.2, 0), p - A(0, s * .8, 0), s * .6, DARK, k=8)]


def cloth(p, q, drop, col, n=8, sag=.12, patch=None):
    """Hide hung from the line p..q, pulled towards drop, with a torn lower edge."""
    p, q, drop = A(*p), A(*q), A(*drop); r_ = np.random.default_rng(int(abs(p.sum() * 100)) + 3); v, nn, ix, co = [], [], [], []; M = 6; N = np.cross(q - p, drop); N /= np.linalg.norm(N); N = N if N[1] >= 0 or N[2] > .5 else -N; tear = r_.uniform(-.10, .10, n + 1); shade = r_.uniform(.78, 1.12, (M, n)); seam = []
    at = lambda i, j: p + (q - p) * j / n + drop * (i / M + (tear[j] if i == M else 0)) - N * sag * np.sin(np.pi * i / M) * (.6 + .4 * np.sin(np.pi * j / n)) - A(0, sag * .5 * np.sin(np.pi * j / n) * (1 - i / M), 0)
    for i in range(M):
        for j in range(n):
            k = len(v); w = patch and (i // 2 * 5 + j // 2 * 3) % 4 == 0; c = np.array(patch if w else col) * (shade[i // 2, j // 2] if patch else .93 + .14 * ((j * 7) % 3) / 2); Q = [at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1)]; m = np.cross(Q[1] - Q[0], Q[2] - Q[0]); m /= np.linalg.norm(m); m = m if m @ N > 0 else -m; v += Q; nn += [m * .5 + N * .5] * 4; co += [[*c, 1]] * 4; ix += [(k, k + 1, k + 2), (k + 1, k + 3, k + 2)]
            if w and i % 2 == 0 and j % 2 == 0 and j + 2 <= n: e = [at(i, j), at(i, j + 2), at(i + 2, j + 2), at(i + 2, j)]; seam += [tube(x + N * .012, y + N * .012, .011, ROPE, k=4, mat=3, cap=False) for x, y in zip(e, e[1:] + e[:1])]
    o = part(v, nn, ix, col, 7); o["col"] = np.array(co, "f4"); return merge([o] + seam)


def merge(P):
    k = 0; ix = []
    for q in P: ix.append(np.asarray(q["ix"]).reshape(-1, 3) + k); k += len(q["v"])
    return dict(v=np.vstack([q["v"] for q in P]), n=np.vstack([q["n"] for q in P]), ix=np.vstack(ix), col=np.vstack([np.broadcast_to(np.asarray(q["col"], "f4"), (len(q["v"]), 4)) for q in P]), mat=P[0]["mat"])


def banner(p, h, w=.42, col=PLUM):
    p = A(*p); o = [beam(p, p + A(0, h, 0), .045, OLD), beam(p + A(-w * .6, h * .93, .03), p + A(w * .6, h * .95, .03), .03, OLD), cloth(p + A(-w / 2, h * .93, .06), p + A(w / 2, h * .94, .06), (0, -h * .42, 0), col, 5, .03)]; e = p + A(0, h * .75, .10); return o + [ball(e + A(s * .075, 0, 0), .05, GLOW, 2, 6) for s in (-1, 1)] + [tube(e + A(-.1, -.10, 0), e + A(.1, -.10, 0), .02, GLOW, mat=2, k=5)]


def hut(_=0):
    o = [stalk((0, 0, 0), .86, 1.75, seed=2, lean=(.12, 0))] + cap((.10, 1.68, 0), 1.30, 1.0, CAP, 3, 11, (.18, -.05)) + door((-.18, 0, .98), .60, 1.02, -.18) + window((.50, .78, .80), .19, .55) + rocks((0, 0, 0), (1.15, 1.0, .20), 9, seed=5)
    a, t = pipe((.62, 2.2, -.15), .85); return o + a + shroom((-1.05, 0, .72), .30, .26, CAP3, 4) + shroom((1.12, 0, .55), .42, .30, CAP2, 6) + lantern((-.72, 1.18, 1.02)) + [beam((-.72, 1.68, .8), (-.72, 1.3, 1.02), .018, ROPE)], [t]


def farm(_=0):
    o = [lathe((x, 0, z), [(1.0, 0), (.95, .10), (.55, .17), (0, .18)], EARTH, 5, 20, wob=.05, seed=int(x * 9 + 40), sq=(1.02, .36)) for x in (-.95, 1.15) for z in (.62, 1.40)]; r_ = np.random.default_rng(5)
    for x in (-.95, 1.15):
        for z in (.62, 1.40):
            for i in range(6): s = r_.uniform(.7, 1.2); o += shroom((x - .78 + i * .31, .10, z + r_.uniform(-.1, .1)), .20 * s, .17 * s, (CAP3, CAP2, CAP)[i % 3], i + 3)
    h, _t = hut(); o += [dict(q, v=(np.asarray(q["v"]) * .92 + A(-.55, 0, -.85)).astype("f4")) for q in h]; w = [stalk((1.35, 0, -.65), .46, 1.25, seed=8)] + cap((1.35, 1.2, -.65), .90, .6, CAP2, 9, 7) + window((1.35, .52, -.20), .13)
    o += w + [beam((x, 0, 1.92), (x + .02, .48, 1.92), .04, OLD) for x in np.arange(-1.95, 2.3, .52)] + [beam((-1.98, .34, 1.95), (2.2, .30, 1.95), .03)] + keg((.45, 0, -.10)) + keg((.78, 0, .10), .14, .30); return o, [tuple(np.array(_t[0]) * .92 + A(-.55, 0, -.85))]


def mill(_=0):
    o = [lathe((0, 0, 0), [(1.05, 0), (.92, .5), (.78, 1.4), (.70, 2.5), (.74, 3.15)], STALK, seed=11, lean=(-.15, 0))] + cap((-.15, 3.05, 0), 1.10, .9, CAP2, 12, 10, (-.15, 0)) + door((.05, 0, 1.04), .56, .95) + window((-.10, 1.65, .78), .16) + window((.72, .95, .62), .13, .8)
    c = A(-.12, 2.45, 1.05); o += [tube(c - A(0, 0, .8), c + A(0, 0, .12), .08, DARK), ball(c + A(0, 0, .12), .14, GOLD, 1, 8)]
    for i in range(5): t = i * 2 * np.pi / 5 + .3; d = A(np.cos(t), np.sin(t), 0); s = A(-d[1], d[0], 0); o += [beam(c, c + d * 1.65, .04, OLD), cloth(c + d * .35 + s * .02, c + d * 1.6 + s * .02, s * .42, (HIDE, PLUM, (.45, .42, .30))[i % 3], 5, .04)]
    return o + rocks((0, 0, 0), (1.25, 1.1, .22), 10, seed=8) + keg((1.15, 0, .85)) + keg((1.45, 0, .55)) + shroom((-1.25, 0, .8), .4, .3, CAP, 3), []


def market(_=0):
    o = []
    for x, c, z in ((-1.55, PLUM, .15), (0, HIDE, .45), (1.6, (.40, .42, .25), .1)):      # stalls
        for s in (-1, 1): o += [beam((x + s * .68, 0, z + .55), (x + s * .64, 1.05, z + .5), .05), beam((x + s * .68, 0, z - .45), (x + s * .66, 1.55, z - .45), .05)]
        o += [cloth((x - .82, 1.62, z - .55), (x + .82, 1.58, z - .55), (0, -.55, 1.35), c, 10, .10, tuple(np.array(c) * .72)), plank((x - .62, .50, z + .42), (x + .62, .52, z + .42), .42, .07)]
        for i in range(5): o.append(ball((x - .5 + i * .25, .60, z + .45), .085, (GOLD, CAP, (.45, .6, .3), CAP2, (.7, .7, .75))[(i + int(x)) % 5], 4 if i else 1, 8))
        o += [plank((x - .6, .25, z + .62), (x + .6, .25, z + .62), .02, .45, OLD, (0, 1, 0))]
    o += [stalk((-.15, 0, -1.15), .62, 2.2, seed=14)] + cap((-.15, 2.1, -1.15), 1.40, .95, CAP3, 15, 12, (.1, 0)) + window((-.15, 1.35, -.55), .18); a, t = pipe((.65, 2.75, -1.3), .7); o += a
    o += keg((-2.35, 0, 1.0)) + keg((-2.02, 0, 1.25), .15, .32) + keg((2.35, 0, .95)) + [beam((-2.3, 0, -.4), (-2.25, 2.15, -.4), .05, OLD), beam((2.35, 0, -.4), (2.3, 2.1, -.4), .05, OLD)]
    for i in range(9): u = i / 8; o += lantern((-2.25 + 4.55 * u, 2.05 - .55 * np.sin(np.pi * u), -.4 + .9 * np.sin(np.pi * u)), (GREEN, GLOW)[i % 2], .075)
    return o, [t]


def barracks(_=0):
    o = []; L_ = 2.0
    for x in np.linspace(-L_, L_, 6):                                                       # ribs of a long hall under hides
        k = [(x, 1.95 * np.sin(t) ** .8 + .02, 1.15 * np.cos(t) - .2) for t in np.linspace(.03, np.pi - .03, 9)]; o += [tube(a, b, .07, (.76, .72, .60), k=7, mat=4) for a, b in zip(k, k[1:])]
    v = [(1.10 * np.cos(t) - .2, 1.85 * np.sin(t) ** .8) for t in np.linspace(.02, np.pi - .02, 11)]
    for i, (a, b) in enumerate(zip(v, v[1:])):
        for j in range(5): x0 = -L_ + j * .8; c = (HIDE, (.42, .30, .22), PLUM, (.36, .34, .24))[(i * 2 + j * 3) % 4]; o.append(plank((x0 + .4, a[1], a[0]), (x0 + .4, b[1], b[0]), .83, .05, c, (0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2 + .2))); o[-1]["mat"] = 7
    o = [q for q in o]; f = 1.0; o += door((-.05, 0, .98), .85, 1.15) + [cloth((-.75, 1.42, .95), (.65, 1.42, .95), (0, -.16, .55), PLUM, 7, .05), beam((-.72, 0, 1.5), (-.72, 1.28, 1.48), .05), beam((.62, 0, 1.5), (.62, 1.28, 1.48), .05)]
    for i, x in enumerate((-1.65, -1.1, 1.05, 1.62)): c = A(x, .62, 1.02); o += [tube(c, c + A(0, .03, .07), .26, (CAP, (.35, .42, .25), PLUM, CAP3)[i], k=14, mat=3), ring(c, c + A(0, .03, .07), .1, .29, SCRAP), ball(c + A(0, .03, .09), .07, SCRAP, k=8)]
    for i in range(5): x = 2.05 + i * .16; o += [beam((x, 0, 1.15), (x + .12, 1.5, .85), .022), tube((x + .12, 1.5, .85), (x + .135, 1.72, .81), .05, SCRAP, .004, 6)]
    o += [beam((1.95, .85, .95), (2.95, .88, .95), .04, OLD), beam((1.98, 0, .95), (1.98, .95, .95), .04, OLD), beam((2.9, 0, .95), (2.9, .95, .95), .04, OLD)]; a, t = pipe((-1.2, 1.7, -.3), .9, .11); return o + a + banner((-2.35, 0, .85), 2.6) + rocks((0, 0, -.1), (2.3, 1.3, .2), 10, seed=21) + shroom((-2.3, 0, 1.5), .3, .24, CAP2, 9), [t]


def tower(_=0):
    o = [beam((x * .62, 0, z * .62), (x * .40 + .06, 3.0, z * .40), .085) for x in (-1, 1) for z in (-1, 1)]
    for y in (.75, 1.65, 2.45): o += [beam((-.60 + y * .07, y, .56 - y * .07), (.62 - y * .05, y + .35, .56 - y * .07), .04, OLD), beam((.62 - y * .05, y - .1, .58 - y * .07), (.60 - y * .05, y + .28, -.5), .04, OLD), beam((-.60 + y * .07, y + .4, .58 - y * .07), (.62 - y * .05, y, .57 - y * .07), .035, OLD)]
    o += [plank((-.80 + i * .23, 3.0, -.72), (-.78 + i * .23, 3.02, .76), .21, .07, tuple(np.array(WOOD) * (.8 + .12 * (i % 3)))) for i in range(8)]
    for i in range(7): x = -.78 + i * .26; o.append(plank((x, 3.0, .76), (x + .02, 3.42 + .05 * (i % 2), .78), .20, .05, tuple(np.array(WOOD) * (.75 + .15 * (i % 3))), (0, 0, 1)))
    for i in range(6): z = -.6 + i * .25; o += [plank((s * .84, 3.0, z), (s * .86, 3.42, z), .20, .05, OLD, (1, 0, 0)) for s in (-1, 1)]
    o += [beam((x * .62, 3, z * .55), (x * .55, 4.05, z * .5), .05) for x in (-1, 1) for z in (-1, 1)] + cap((.03, 4.0, 0), 1.12, .85, CAP2, 22, 10, (.10, 0)) + lantern((0, 3.62, .55), GREEN, .13) + [ball((0, 3.35, 0), .2, (.36, .5, .2), 4, 10)]
    o += [beam((-.62, 0, .72), (-.40, 3.05, .62), .03), beam((-.36, 0, .74), (-.18, 3.05, .64), .03)] + [beam((-.62 + y * .07, y, .73 - y * .03), (-.36 + y * .06, y, .75 - y * .03), .022, ROPE) for y in np.arange(.25, 2.9, .28)]
    return o + rocks((0, 0, 0), (.75, .7, .24), 8, seed=31) + keg((.75, 0, .55)), []


def mine(_=0):
    o = rocks((0, 0, -1.0), (1.35, .55, .95), 9, seed=41) + rocks((0, 0, .1), (1.75, .6, .32), 12, seed=42) + [lathe((0, 0, -1.05), [(1.55, 0), (1.35, .7), (.95, 1.35), (.45, 1.75), (0, 1.85)], tuple(np.array(ROCK) * .85), 5, 9, wob=.10, seed=43)]
    o += [tube((0, .50, .10), (0, .50, .62), .62, (.05, .04, .03), k=18, mat=2), tube((0, .24, .62), (0, .24, .635), .30, (.55, .36, .10), k=14, mat=2)] + [beam((-.62, 0, .72), (-.54, 1.15, .70), .10), beam((.62, 0, .72), (.56, 1.12, .70), .10), beam((-.84, 1.10, .72), (.82, 1.20, .72), .11, OLD)] + lantern((-.02, .98, .90), GREEN, .09)
    r_ = np.random.default_rng(9); o += [ball((x, y, z), .06, GOLD, 1, 6) for x, y, z in ((-.95, .75, .25), (.88, .92, .1), (1.2, .4, .45), (-.6, 1.55, -.15), (.45, 1.5, -.1), (-1.35, .35, .5))]
    o += [beam((-.17, .03, .5), (-.45, .03, 1.75), .03, SCRAP), beam((.17, .03, .5), (.0, .03, 1.8), .03, SCRAP)]; c = A(-.18, .20, 1.35); o += [plank(c + A(-.25, .12, 0), c + A(.25, .12, 0), .42, .30, WOOD)] + [ball(c + A(r_.uniform(-.2, .2), .32, r_.uniform(-.15, .15)), .10, GOLD, 1, 7) for _ in range(7)] + [tube(c + A(x, -.08, .18), c + A(x, -.08, .25), .10, DARK, k=10) for x in (-.16, .16)]
    a, t = pipe((.85, 1.0, -.3), 1.35, .14, .22); return o + a + keg((1.25, 0, .85), .18, .40) + keg((1.55, 0, .60), .17, .36) + keg((1.40, .38, .72), .15, .32) + shroom((-1.5, 0, .9), .4, .3, CAP2, 5), [t]


def gear(c, r, col, teeth=16, d=(0, 0, 1), th=.03):
    c, d = A(*c), A(*d); a = np.cross(d, (0, 1, 0)); a /= np.linalg.norm(a); u = np.cross(a, d); o = [tube(c - d * th, c + d * th, r, col, k=28), tube(c - d * th * 2, c + d * th * 2, r * .22, DARK)]
    return o + [tube(c + (a * np.cos(t) + u * np.sin(t)) * r * .95, c + (a * np.cos(t + .12) + u * np.sin(t + .12)) * r * 1.16, r * .085, col, .004, 4) for t in np.arange(teeth) * 2 * np.pi / teeth]


def lumber(_=0):
    o = [beam((x, 0, z), (x + .04, h, z), .075) for x, z, h in ((-1.55, -.9, 1.85), (-.35, -.95, 2.05), (.85, -.9, 1.9), (-1.55, .35, 1.35), (.85, .35, 1.4))] + [cloth((-1.75, 2.0, -1.05), (1.05, 2.05, -1.05), (0, -.62, 1.55), HIDE, 12, .12, PLUM), beam((-1.8, 1.98, -1.05), (1.1, 2.06, -1.05), .06, OLD), beam((-1.75, 1.40, .42), (1.05, 1.42, .42), .05, OLD)]
    o += [plank((-1.7, .62, .55), (1.35, .62, .55), .50, .08, WOOD)] + [beam((x, 0, z), (x, .60, z), .05, OLD) for x in (-1.5, -.2, 1.2) for z in (.38, .75)] + gear((.30, .78, .55), .62, (.70, .72, .75), 18) + [tube((-1.6, .84, .62), (.12, .84, .62), .17, (.46, .32, .20), k=12, mat=3), tube((-1.62, .84, .62), (-1.60, .84, .62), .15, (.72, .56, .36), k=12, mat=4)]
    o += gear((1.55, 1.05, -.1), .55, (.42, .30, .2), 10, (0, 0, 1), .07) + [tube((.3, .78, .50), (.3, .78, -.3), .05, DARK), tube((1.55, 1.05, -.3), (.3, 1.1, -.3), .04, ROPE)] + [lathe((1.65, 0, -.55), [(.42, 0), (.45, .5), (.36, 1.0), (.18, 1.2), (0, 1.22)], (.45, .30, .22), 1, 16, seed=3)]; a, t = pipe((1.65, 1.1, -.55), 1.25, .10); o += a + window((1.65, .45, -.12), .13, 0, (1., .5, .15))
    for i, (x, y) in enumerate(((0, 0), (1, 0), (2, 0), (.5, 1), (1.5, 1), (1, 2))): p = A(-2.35 + x * .34, .16 + y * .28, -.6); o += [tube(p, p + A(.05, 0, 1.55), .165, tuple(np.array((.42, .30, .19)) * (.85 + .1 * (i % 3))), k=10, mat=3), tube(p + A(.05, 0, 1.55), p + A(.05, 0, 1.57), .14, (.74, .58, .38), k=10, mat=4)]
    return o + shroom((2.2, 0, .5), .45, .34, CAP, 8) + shroom((2.45, 0, .85), .25, .2, CAP3, 9), [t]


def quarry(_=0):
    o = rocks((-.35, 0, -.7), (1.6, .5, .85), 10, (.52, .53, .55), 51) + rocks((0, 0, .55), (2.0, .5, .27), 16, (.56, .57, .60), 52); p = A(1.05, 0, -.1)
    o += [beam(p, p + A(-.05, 2.35, 0), .10), beam(p + A(.5, 0, .45), p + A(0, 1.5, .05), .06, OLD), beam(p + A(.6, 0, -.4), p + A(0, 1.5, 0), .06, OLD), beam(p + A(.75, 1.75, -.1), p + A(-1.75, 2.72, .25), .075), beam(p + A(-1.6, 2.65, .22), p + A(-1.62, 1.30, .30), .022, ROPE), lathe(tuple(p + A(-1.62, .72, .30)), [(.32, 0), (.34, .3), (.22, .52), (0, .56)], ROCK, 5, 7, wob=.1, seed=6)] + keg(p + A(.75, 1.35, -.2), .22, .4)
    o += keg((1.55, 0, .85), .19, .42, (.50, .17, .13)) + keg((1.95, 0, .62), .19, .42, (.50, .17, .13)) + keg((1.74, .42, .72), .17, .36, (.50, .17, .13)) + [beam((1.55, .42, .85), (1.35, .58, .95), .014, ROPE), ball((1.35, .58, .95), .04, FIRE, 2, 6)]
    h = [stalk((-1.45, 0, .15), .42, .85, seed=17)] + cap((-1.45, .8, .15), .92, .62, CAP2, 18, 7) + door((-1.45, 0, .62), .36, .58); return o + h, []


def hall(_=0):
    L1 = [(1.95, 0), (1.75, .5), (1.45, 1.4), (1.28, 2.6), (1.30, 3.9), (1.45, 4.8)]; o = [lathe((0, 0, 0), L1, STALK, seed=61, lean=(.10, 0), wob=.04, k=40)] + cap((.10, 4.75, 0), 2.45, 1.75, CAP, 62, 16, (.25, -.1)) + [stalk((.2, 6.2, -.1), .62, 1.3, seed=63)] + cap((.25, 7.35, -.1), 1.15, .95, CAP2, 64, 10, (.12, 0)) + window((.22, 6.95, .50), .20)
    for x, z, h, r, R, c, s in ((-2.25, .35, 2.0, .72, 1.30, CAP2, 65), (2.35, .25, 2.6, .72, 1.30, CAP3, 66), (-1.55, -1.5, 3.4, .6, 1.2, CAP3, 67)): o += [stalk((x, 0, z), r, h, seed=s)] + cap((x, h - .05, z), R, R * .75, c, s + 1, 9) + window((x, h * .68, z + r * .92), .17) + window((x + .32, h * .30, z + r * .95), .13, .3)
    o += [tube((0, .85, 1.62), (0, .85, 1.90), 1.02, OLD, k=24, mat=3), tube((0, .85, 1.90), (0, .85, 1.93), .86, (.10, .06, .04), k=24, mat=2)] + [plank((x, max(.02, .85 - np.sqrt(max(.02, .74 - x * x))), 1.98), (x, .85 + np.sqrt(max(.02, .74 - x * x)), 1.98), .24, .06, tuple(np.array(WOOD) * (.85 + .1 * (i % 3))), (0, 0, 1)) for i, x in enumerate(np.arange(-.72, .8, .245))] + [tube((-.80, y, 2.03), (.80, y, 2.03), .045, SCRAP, k=6) for y in (.45, 1.15)]
    for s in (-1, 1): o += [ball((s * .42, 3.05, 1.30), .33, GLOW, 2, 14, (1, 1.1, .35)), ball((s * .38, 3.03, 1.42), .11, (.1, .05, .02), 2, 8, (.6, 1.4, .4)), beam((s * .06, 3.25, 1.50), (s * .82, 3.55, 1.30), .10, OLD)]      # the house looks at you
    o += [tube((s * (.16 + .30 * i), 2.42, 1.44 - .05 * i), (s * (.16 + .30 * i), 2.06, 1.62 - .05 * i), .09, (.86, .82, .68), .01, 6, 4) for s in (-1, 1) for i in range(3)]
    for x0, y0, z0, x1, y1, z1 in ((-1.35, 1.95, 1.05, -2.0, 1.75, 1.2), (1.35, 2.1, 1.05, 2.1, 2.05, 1.1)): o += [plank((x0, y0, z0), (x1, y1, z1), .5, .07), beam((x0, y0 + .4, z0 + .25), (x1, y1 + .4, z1 + .25), .025, ROPE)] + [beam((x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, z0 + .25 + (z1 - z0) * u), (x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + .42, z0 + .25 + (z1 - z0) * u), .03, OLD) for u in (.1, .5, .9)]
    T = [];
    for p, h, r in (((1.45, 5.7, -.4), 1.4, .19), ((1.95, 5.2, .0), 1.1, .15), ((-1.35, 5.8, -.5), 1.3, .17)): a, t = pipe(p, h, r); o += a; T.append(t)
    o += gear((-1.02, 3.35, 1.18), .42, BRASS, 12) + gear((-1.52, 3.62, .95), .28, COPPER, 10) + banner((-1.45, 0, 2.15), 2.4, .5) + banner((1.45, 0, 2.15), 2.4, .5) + rocks((0, 0, .2), (3.0, 1.7, .32), 22, seed=69) + keg((2.7, 0, 1.6), .2, .44) + keg((3.05, 0, 1.35), .2, .44)
    for i in range(11): u = i / 10; o += lantern((-2.4 + 4.9 * u, 3.55 - .5 * np.sin(np.pi * u), 1.35 + .9 * np.sin(np.pi * u)), (GREEN, GLOW)[i % 2], .085)
    return o, T


def posts(x0, x1, z, h, seed, r=.17, skip=()):
    """Crooked green logs side by side, sharpened, tied with rope."""
    r_ = np.random.default_rng(seed); o = []; n = int(round((x1 - x0) / .29))
    for i in range(n):
        x = x0 + (x1 - x0) * (i + .5) / n; k = h * r_.uniform(.88, 1.10); l = r_.uniform(-.06, .06); c = tuple(np.array(((.24, .30, .15), (.30, .26, .16), (.20, .34, .16))[i % 3]) * r_.uniform(.85, 1.15)); rr = r * r_.uniform(.85, 1.05)
        if any(a < x < b for a, b in skip): continue
        o += [tube((x, 0, z), (x + l, k, z), rr, c, rr * .93, 9, 3), tube((x + l, k, z), (x + l * 1.2, k + .34, z), rr * .93, (.62, .50, .32), .02, 9, 3)]
    return o


PER = 256 / 38
GROW = 1.12
TILED = {"g_wall": PER, "wall": 4.0}


def wall(_=0):
    o = []
    for t in (-1, 0, 1):
        X = t * PER; o += [dict(q, v=(np.asarray(q["v"]) + A(X, 0, 0)).astype("f4")) for q in posts(0, PER, 0, 2.0, 91) + shroom((1.4, 0, .5), .28, .24, CAP, 5) + shroom((4.9, 0, .45), .36, .28, CAP2, 6) + rocks((3.2, 0, .3), (2.6, .2, .16), 6, seed=92)]
        o += [plank((X, y, .20), (X + PER, y, .20), .16, .10, OLD, (0, 0, 1)) for y in (.62, 1.5)]
        for u, c in ((.9, CAP), (2.6, PLUM), (4.2, CAP3), (5.9, CAP)): p = A(X + u, 1.08, .22); o += [tube(p, p + A(0, .02, .07), .30, c, k=16, mat=3), ball(p + A(0, .02, .09), .08, SCRAP, k=8), ring(p, p + A(0, .02, .07), .2, .33, SCRAP)]
    return o, []


def walltower(_=0):
    o = [lathe((0, 0, 0), [(1.0, 0), (.85, .6), (.74, 2.2), (.78, 3.3)], STALK, seed=95, lean=(.08, 0))] + cap((.08, 3.2, 0), 1.35, 1.0, CAP, 96, 12) + window((.02, 2.35, .76), .19) + window((-.2, 1.2, .82), .15) + banner((.95, 0, .95), 2.5, .5); return o + rocks((0, 0, 0), (1.2, 1.0, .22), 9, seed=97) + shroom((-1.0, 0, .8), .4, .32, CAP2, 3), []


def gate(_=0, broken=False):
    o = []
    for s in (-1, 1): o += [lathe((s * 1.75, 0, 0), [(.80, 0), (.66, .6), (.58, 2.4), (.62, 3.0)], STALK, seed=98 + s, lean=(-s * .1, 0))] + cap((s * 1.65, 2.9, 0), 1.05, .8, CAP2 if s < 0 else CAP, 99 + s, 9) + window((s * 1.70, 2.2, .62), .15) + (banner((s * 2.35, 0, .85), 2.3, .5) if not (broken and s > 0) else [])
    if broken: return o + [beam((-1.2, 2.85, .1), (.35, 1.7, .5), .12, OLD), plank((-.9, .05, .9), (.5, .08, 1.5), .5, .08, WOOD), plank((.2, .05, .3), (1.0, .55, .9), .45, .08, WOOD)] + rocks((0, 0, .4), (1.6, .7, .22), 14, seed=88) + keg((.9, 0, 1.2)), []
    o += [beam((-1.3, 2.75, .1), (1.3, 2.85, .1), .14, OLD), beam((-1.3, 3.1, .1), (1.3, 3.15, .1), .09, OLD)] + [plank((x, 0, .25), (x, 2.55 - .35 * abs(x), .25), .27, .10, tuple(np.array(WOOD) * (.8 + .12 * (i % 3))), (0, 0, 1)) for i, x in enumerate(np.arange(-1.0, 1.1, .286))] + [plank((-1.1, y, .33), (1.1, y + .04, .33), .14, .05, SCRAP, (0, 0, 1)) for y in (.55, 1.65)]
    o += [ball((s * .32, 1.62, .42), .20, GLOW, 2, 12, (1, 1, .4)) for s in (-1, 1)] + [ball((s * .30, 1.60, .50), .07, (.1, .05, .02), 2, 8) for s in (-1, 1)] + [tube((x, 1.18, .42), (x, .92, .50), .07, (.86, .82, .68), .01, 6, 4) for x in (-.42, -.21, 0, .21, .42)]
    for i in range(7): u = i / 6; o += lantern((-1.2 + 2.4 * u, 2.62 - .3 * np.sin(np.pi * u), .55), (GREEN, (1., .30, .20))[i % 2], .08)
    return o, []


L = {"g_wall": (wall, 38, (300, 150), (22, 112)), "g_walltower": (walltower, 38, (190, 270), (70, 215)), "g_gate": (gate, 38, (280, 270), (120, 205)), "g_gate_broken": (lambda: gate(0, True), 38, (280, 270), (120, 205)), "g_hut": (hut, 36, (220, 230), (100, 160)), "g_farm": (farm, 36, (260, 260), (120, 160)), "g_mill": (mill, 37, (240, 300), (110, 220)), "g_market": (market, 36, (300, 280), (135, 185)), "g_barracks": (barracks, 38, (320, 280), (140, 190)), "g_tower": (tower, 38, (220, 320), (90, 245)),
     "g_mine": (mine, 38, (240, 230), (105, 150)), "g_lumber": (lumber, 38, (300, 240), (130, 155)), "g_quarry": (quarry, 38, (280, 250), (125, 165)), "g_hall": (hall, 40, (480, 580), (200, 440))}
def clump(n):
    """Wild mushrooms for the ground of the goblin town."""
    r_ = np.random.default_rng(70 + n); o = []
    for i in range((3, 4, 1, 5)[n]):
        s = (1., .8, 1.9, .55)[n] * r_.uniform(.65, 1.1); o += shroom((r_.uniform(-.75, .75) * (i > 0), 0, r_.uniform(-.4, .4) * (i > 0)), .75 * s, .55 * s, (CAP, CAP2, CAP3)[(i + n) % 3], n * 9 + i)
    return o + (lantern((.6, .15, .3), GREEN, .07) if n == 3 else []) + rocks((0, 0, 0), (.7, .4, .13), 4, seed=80 + n)


def decor():
    """Adds the wild mushrooms under the other pictures of the decor sheet. Run again after  hd.py decor."""
    f = os.path.join(B, "../terrain/decor.json"); D = json.load(open(f)); im = np.asarray(Image.open(os.path.join(B, "../hd/terrain/decor.pic")).convert("RGBA")); D = {k: v for k, v in D.items() if not k.startswith("shroom")}; h = max(d["rect"][1] + d["rect"][3] for d in D.values()) + 4; im = im[:h]; x, C = 4, []
    for n in range(4):
        r = render.Renderer(360, 300, 34 * Z, (150, 200), ss=3); q = (r.draw(clump(n), .5) * 255).clip(0, 255).astype("u1"); q[q[..., 3] < 6] = 0; ys, xs = np.where(q[..., 3] > 0); c = q[ys.min():ys.max() + 1, xs.min():xs.max() + 1]; D["shroom_" + "abcd"[n]] = dict(rect=[x, h, c.shape[1], c.shape[0]], foot=[(150 - int(xs.min())) // Z, (200 - int(ys.min())) // Z], kind="prop"); C.append((x, c)); x += c.shape[1] + 4
    row = np.zeros((max(c.shape[0] for _, c in C) + 4, im.shape[1], 4), "u1")
    for x, c in C: row[:c.shape[0], x:x + c.shape[1]] = c
    hd.save(hd.steps(np.vstack([im, row])), "terrain/decor", 90); json.dump(D, open(f, "w"), separators=(",", ":")); Image.fromarray(row).save("/tmp/look/shroom.png"); print("decor", im.shape, row.shape)


def run(L, test, only, snow=0., sheet="/tmp/look/gh.png"):
    """L: name -> (maker, points per unit, ...). Seen from the corner, as the game shows the field. The size of the picture is found by itself."""
    j = json.load(open(B + "buildings.json")); T = []
    for n, (f, ppu, *_r) in L.items():
        if only and n not in only: continue
        P, tips = f(); ppu *= GROW; r = render.Renderer(8, 8, ppu * Z, (4, 4), ss=1); v = np.vstack([q["v"] for q in P]).astype(float); v = np.vstack([v, v * [1, 0, 1] + np.maximum(v[:, 1:2], 0) * (r.fx * .44 + r.fz * .10)]); e = v @ r.M[:2, :3].T * 4 / Z * Z; lo, hi = e.min(0), e.max(0); r.c.release()
        foot = (int(-lo[0]) + 12, int(hi[1]) + 12); big = (foot[0] + int(hi[0]) + 12, foot[1] + int(-lo[1]) + 12); r = render.Renderer(*big, ppu * Z, foot, ss=3, snow=snow); q = (r.draw(P, .5) * 255).clip(0, 255).astype("u1"); q[q[..., 3] < 6] = 0; ys, xs = np.where(q[..., 3] > 0); b = [xs.min(), ys.min(), xs.max() + 1, ys.max() + 1]; tile = {}
        if n in TILED: d = TILED[n] * ppu * Z * np.sqrt(.5); b[0] = int(round(foot[0] - d / 2)); b[2] = b[0] + int(round(d)); tile = dict(tile_w=float(round(d) / Z / .83))      # one period of a long wall
        l = q[..., :3].astype("f4") @ np.array([.35, .5, .15], "f4"); q[..., :3] = (l[..., None] + (q[..., :3] - l[..., None]) * .92).clip(0, 255); c = q[b[1]:b[3], b[0]:b[2]]; print(n, c.shape, "foot", (foot[0] - b[0]) / Z, (foot[1] - b[1]) / Z, flush=True); T.append(c)
        if not test: hd.save(hd.steps(c.copy()), "buildings/" + n, 82); sm = [[int((e[0] + 1) * big[0] / 2 - foot[0]) // Z, int((1 - e[1]) * big[1] / 2 - foot[1]) // Z] for e in (r.M @ np.array([*t, 1.]) for t in tips)]; j[n] = dict(foot=[float(foot[0] - b[0]) / Z, float(foot[1] - b[1]) / Z], size=[c.shape[1] / Z, c.shape[0] / Z], res=Z, **(dict(smoke=sm) if sm else {}), **tile)
        r.c.release()
    if not test: json.dump(j, open(B + "buildings.json", "w"), separators=(",", ":"))
    R, row, w = [], [], 0
    for c in T:
        if w + c.shape[1] > 2000 and row: R.append(row); row, w = [], 0
        row.append(c); w += c.shape[1]
    R.append(row); o = Image.new("RGB", (2000, sum(max(c.shape[0] for c in q) for q in R)), (150, 158, 140)); y = 0
    for q in R:
        x = 0; h = max(c.shape[0] for c in q)
        for c in q: i = Image.fromarray(c); o.paste(i, (x, y + h - i.height), i); x += i.width
        y += h
    o.save(sheet); print(o.size)


if __name__ == "__main__":
    if "decor" in sys.argv: decor(); sys.exit()
    run(L, "--test" in sys.argv, [a for a in sys.argv[1:] if a != "--test"])
