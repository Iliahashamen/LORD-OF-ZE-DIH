"""Cyborgs of iron and steam. Base bodies: MegaGlest "Tech" faction (CC BY-SA 3.0), rebuilt here with boilers, chimneys, pistons and furnace eyes.
xvfb-run -a python3 tools/cyborg/build.py <.../megapack/factions/tech/units> [unit ...] [--test]"""
import sys, os, json, difflib
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as gf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import g3d, render
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../assets/units/")
IRON, DARK, BRASS, COPPER, FIRE, RED = (.46, .48, .53), (.17, .17, .20), (.74, .53, .24), (.62, .33, .20), (1., .52, .13), (.52, .10, .08)


# ------------------------------------------------------------------ solids
def part(v, n, ix, col, mat=1): return dict(v=np.array(v, "f4"), n=np.array(n, "f4"), ix=np.array(ix), col=np.array([*col, 1.], "f4"), mat=mat)


def frame(d):
    d = np.array(d, float); d /= np.linalg.norm(d); a = np.cross(d, (0, 0, 1) if abs(d[2]) < .9 else (1, 0, 0)); a /= np.linalg.norm(a); return d, a, np.cross(d, a)


def tube(p, q, r, col, r2=None, k=14, mat=1, cap=True):
    p, q = np.array(p, float), np.array(q, float); d, a, b = frame(q - p); r2 = r if r2 is None else r2; v, n, ix = [], [], []
    for i in range(k + 1):
        t = 2 * np.pi * i / k; u = a * np.cos(t) + b * np.sin(t); v += [p + u * r, q + u * r2]; n += [u, u]
        if i < k: j = 2 * i; ix += [(j, j + 1, j + 2), (j + 1, j + 3, j + 2)]
    if cap:
        for c, rr, m in ((p, r, -d), (q, r2, d)):
            s = len(v); v.append(c); n.append(m)
            for i in range(k + 1): t = 2 * np.pi * i / k; v.append(c + (a * np.cos(t) + b * np.sin(t)) * rr); n.append(m)
            ix += [(s, s + 1 + i, s + 2 + i) for i in range(k)]
    return part(v, n, ix, col, mat)


def ball(c, r, col, mat=1, k=12, sq=(1, 1, 1)):
    v, n, ix = [], [], []; w = k + 1
    for i in range(k + 1):
        for j in range(w):
            a, b = np.pi * i / k, 2 * np.pi * j / k; u = np.array([np.sin(a) * np.cos(b), np.cos(a), np.sin(a) * np.sin(b)]); v.append(np.array(c) + u * r * np.array(sq)); n.append(u)
            if i < k and j < k: q = i * w + j; ix += [(q, q + 1, q + w), (q + 1, q + w + 1, q + w)]
    return part(v, n, ix, col, mat)


def ring(p, q, t, r, col, k=14): d = np.array(q, float) - p; c = np.array(p) + d * t; d = d / np.linalg.norm(d) * .022; return tube(c - d, c + d, r, col, k=k)


def rivets(p, q, r, n, col=BRASS):
    d, a, b = frame(np.array(q, float) - p); return [ball(np.array(p) + (a * np.cos(t) + b * np.sin(t)) * r, .022, col, k=6) for t in np.arange(n) * 2 * np.pi / n]


# ------------------------------------------------------------------ the old skin becomes metal
def ironize(t, tint, warm, k=1.0, gam=.8):
    """t: texture. tint: colour of plain parts. warm: colour that replaces leather, wood and gold."""
    a = t[..., :3].astype("f4") / 255; l = a @ np.array([.3, .59, .11], "f4"); mx, mn = a.max(2), a.min(2); sat = (mx - mn) / np.maximum(mx, .05)
    w = np.clip((sat - .32) / .2, 0, 1) * (a[..., 0] > a[..., 2] * 1.25); l = (l ** gam) * 1.55 * k
    c = l[..., None] * (np.array(tint) * (1 - w[..., None]) + np.array(warm) * w[..., None]) * 1.35; c = c * .86 + a * .14
    return np.dstack([(c.clip(0, 1) * 255).astype("u1"), t[..., 3]])


# ------------------------------------------------------------------ bones: solids ride on a piece of the body
def fit(A, B):
    ca, cb = A.mean(0), B.mean(0); u, _, vt = np.linalg.svd((A - ca).T @ (B - cb)); d = np.sign(np.linalg.det(vt.T @ u.T)); R = vt.T @ np.diag([1, 1, d]) @ u.T; return R, cb - R @ ca


class Body:
    def __init__(s, root, unit, anims, skip=()):
        s.m = {k: [q for q in g3d.load(f"{root}/{unit}/models/{unit}_{f}.g3d") if q["v"].size and q["tex"] is not None] for k, f in anims.items()}
        s.ref = s.main(s.m["idle"]); s.map = {}
        for k, m in s.m.items():
            q = s.main(m)
            if len(q["uv"]) == len(s.ref["uv"]): s.map[k] = (np.arange(len(q["uv"])),) * 2; continue
            f = lambda r: [tuple(np.round(x, 4)) for x in r["uv"]]; I, J = [], []
            for a, b, n in difflib.SequenceMatcher(None, f(s.ref), f(q), False).get_matching_blocks(): I += range(a, a + n); J += range(b, b + n)
            s.map[k] = (np.array(I), np.array(J))
        s.tex = {}

    @staticmethod
    def main(m): return max(m, key=lambda q: q["v"].shape[1])

    def at(s, q, key, t):
        f = q[key].shape[0]; t = t * (f - 1) if f > 1 else 0; i = int(t); w = t - i; a, b = q[key][i], q[key][min(i + 1, f - 1)]; return a * (1 - w) + b * w

    def bone(s, k, t, pick):
        I, J = s.map[k]; q = s.main(s.m[k]); V = s.at(q, "v", t); m = pick(s.ref["v"][0][I]); return fit(s.ref["v"][0][I][m].astype(float), V[J][m].astype(float))

    def skin(s, tex, k): i = (id(tex), k[0]); s.tex.setdefault(i, k[1](tex)); return s.tex[i]


def ride(parts, bone): R, c = bone; return [dict(p, v=(p["v"] @ R.T + c).astype("f4"), n=(p["n"] @ R.T).astype("f4")) for p in parts]


HEAD = lambda v: v[:, 1] > 1.78
CHEST = lambda v: (v[:, 1] > 1.15) & (v[:, 1] < 1.68) & (abs(v[:, 0]) < .22)
FOREL = lambda v: (v[:, 0] > .30) & (v[:, 1] > .75) & (v[:, 1] < 1.32)
FORER = lambda v: (v[:, 0] < -.30) & (v[:, 1] > .75) & (v[:, 1] < 1.32)


def face(b, helm=None):
    """Furnace eyes where the head really is, and an iron dome over it when asked."""
    v = b.ref["v"][0]; h = v[HEAD(v) & (abs(v[:, 0]) < .2)]; y0, y1 = h[:, 1].min(), h[:, 1].max(); c = (h.min(0) + h.max(0)) / 2; y = y0 + .52 * (y1 - y0); near = h[abs(h[:, 1] - y) < .10]; z = near[:, 2].max(); o = []
    if helm:
        r = max(np.ptp(h[:, 0]), np.ptp(h[:, 2])) / 2 + .035; o = [ball((c[0], y, c[2]), r, helm, sq=(.95, 1.12, 1.)), ring((c[0], y + .04, c[2] - .001), (c[0], y + .05, c[2]), 0, r + .012, BRASS), tube((c[0], y + r, c[2]), (c[0], y + r * 1.5, c[2]), .03, BRASS, .008)]
        o += [tube((c[0] - .02, y - .10, c[2] + r * .85), (c[0] - .02, y - .24, c[2] + r * .75), .045, DARK)]; z = c[2] + r * .93
    return o + [ball((c[0] + s * .058, y - .005, z), .036, FIRE, 2, 8, (1.2, .85, .8)) for s in (-1, 1)]


def boiler(r=.17, y0=1.02, y1=1.66, z=-.34, stack=.55, main=IRON):
    p, q = (0, y0, z), (0, y1, z); o = [tube(p, q, r, main), ball(q, r, main, sq=(1, .6, 1)), ball(p, r, DARK, sq=(1, .4, 1))] + [ring(p, q, t, r + .012, BRASS) for t in (.06, .5, .94)]
    for s in (-1, 1):
        a, b = np.array((s * .10, y1 - .02, z - .02)), np.array((s * .15, y1 + stack, z - .08)); o += [tube(a, b, .047, DARK), tube(b - (0, .07, 0), b + (0, .03, 0), .068, COPPER), tube(b + (0, .02, 0), b + (0, .035, 0), .045, FIRE, mat=2)]
    o += [tube((0, y0 + .22, z - r + .03), (0, y0 + .22, z - r - .02), .085, DARK), tube((0, y0 + .22, z - r - .015), (0, y0 + .22, z - r - .03), .062, FIRE, mat=2)]
    o += [tube((s * .16, y0 + .1, z + .03), (s * .24, y1 - .12, z + .22), .026, COPPER) for s in (-1, 1)]
    return o, [np.array((s * .15, y1 + stack + .05, z - .08)) for s in (-1, 1)]


def gauge(y=1.42, z=.20): return [tube((0, y, z), (0, y, z + .04), .085, BRASS), tube((0, y, z + .035), (0, y, z + .05), .060, FIRE, mat=2)] + rivets((0, y, z + .03), (0, y, z + .06), .115, 6, DARK)


def pauldrons(y=1.62, x=.30, r=.155, col=IRON):
    o = []
    for s in (-1, 1): o += [ball((s * x, y, -.01), r, col, sq=(1.05, .8, 1.1)), tube((s * x, y + .08, 0), (s * (x + .06), y + .22, 0), .04, BRASS, .004)]
    return o


def piston(b, side):
    v = b.ref["v"][0]; m = v[(FOREL if side > 0 else FORER)(v)]; up, lo = m[m[:, 1] > np.quantile(m[:, 1], .7)].mean(0), m[m[:, 1] < np.quantile(m[:, 1], .4)].mean(0); lo = lo + (up - lo) * .25; o = np.array([side * .085, 0, -.02])
    return [tube(up, lo, .092, IRON), ring(up, lo, .1, .104, BRASS), ring(up, lo, .9, .104, BRASS), tube(up + o, lo + o, .026, COPPER)]
    x = side * .43; return [tube((x, 1.28, -.02), (x + side * .03, .98, .05), .088, IRON), ring((x, 1.28, -.02), (x + side * .03, .98, .05), .1, .1, BRASS), ring((x, 1.28, -.02), (x + side * .03, .98, .05), .9, .1, BRASS), tube((x + side * .1, 1.36, -.05), (x + side * .12, 1.02, .02), .026, COPPER)]


STEEL = ("steel", lambda t: ironize(t, (.52, .55, .62), BRASS, .9)); HORSE = ("horse", lambda t: ironize(t, (.62, .65, .72), (.36, .27, .24), 1.0)); RUST = ("rust", lambda t: ironize(t, (.60, .60, .66), COPPER, .95)); HOT = ("hot", lambda t: ironize(t, (.40, .41, .47), (.50, .17, .12), 1.0))


def human(b, k, t, look, stack=.45, plates=IRON, left=True, helm=None):
    P = [dict(v=b.at(q, "v", t), n=b.at(q, "n", t), uv=q["uv"], ix=q["ix"], tex=b.skin(q["tex"], look), mat=6) for q in b.m[k]]
    ch, hd = b.bone(k, t, CHEST), b.bone(k, t, HEAD); bo, tip = boiler(stack=stack, main=plates); P += ride(bo + gauge() + pauldrons(col=plates), ch) + ride(face(b, helm), hd)
    P += ride(piston(b, -1), b.bone(k, t, FORER))
    if left: P += ride(piston(b, 1), b.bone(k, t, FOREL))
    return P, [ch[0] @ x + ch[1] for x in tip]


def plain(b, k, t, look): return [dict(v=b.at(q, "v", t), n=b.at(q, "n", t), uv=q["uv"], ix=q["ix"], tex=b.skin(q["tex"], look), mat=6) for q in b.m[k]]


def box(b, k, t, pick): return b.bone(k, t, pick)


def rider(b, k, t):
    """An iron horse with a firebox in its chest and chimneys behind the saddle."""
    P = plain(b, k, t, HORSE); big = b.ref["v"][0]; bd = b.bone(k, t, lambda v: (v[:, 1] > .95) & (v[:, 1] < 1.45) & (abs(v[:, 0]) < .34) & (v[:, 2] > -.75) & (v[:, 2] < .55))
    hd = b.bone(k, t, lambda v: (v[:, 2] > .85) & (v[:, 1] > 1.35) & (abs(v[:, 0]) < .3)); rd = b.bone(k, t, lambda v: (v[:, 1] > 2.05) & (abs(v[:, 0]) < .3) & (abs(v[:, 2]) < .5))
    o, tip = [], []
    for s in (-1, 1):
        x, y = np.array((s * .17, 1.35, -.62)), np.array((s * .24, 2.02, -.92)); o += [tube(x, y, .062, DARK), tube(x + (y - x) * .9, y + (y - x) * .05, .088, COPPER), tube(y + (y - x) * .05, y + (y - x) * .07, .06, FIRE, mat=2)]; tip.append(y)
        o += [tube((s * .27, 1.05, .35), (s * .30, 1.2, -.62), .035, COPPER)]
    o += [tube((-.24, 1.32, -.68), (.24, 1.32, -.68), .17, IRON), ring((-.24, 1.32, -.68), (.24, 1.32, -.68), .1, .18, BRASS), ring((-.24, 1.32, -.68), (.24, 1.32, -.68), .9, .18, BRASS)]
    o += [tube((0, 1.18, .50), (0, 1.16, .60), .17, BRASS), tube((0, 1.16, .59), (0, 1.155, .615), .125, FIRE, mat=2)] + rivets((0, 1.16, .60), (0, 1.155, .63), .15, 7, DARK)
    P += ride(o, bd); h = big[(big[:, 2] > .85) & (big[:, 1] > 1.35) & (abs(big[:, 0]) < .3)]; m = (h.min(0) + h.max(0)) / 2; P += ride([ball((s * .10, m[1] + .06, m[2] - .02), .035, FIRE, 2, 8) for s in (-1, 1)], hd)
    r = big[(big[:, 1] > 2.12) & (abs(big[:, 0]) < .25) & (abs(big[:, 2]) < .5)]; m = (r.min(0) + r.max(0)) / 2; P += ride([ball((m[0] + s * .05, m[1] + .02, r[:, 2].max() + .005), .03, FIRE, 2, 8) for s in (-1, 1)], rd); return P, [bd[0] @ x + bd[1] for x in tip]


def walker(b, k, t, boss=False):
    """The walking furnace. The boss has four chimneys, a bigger fire and a crown of spikes."""
    P = [p for p in plain(b, k, t, HOT if boss else RUST) if len(p["v"]) > 20]
    if k == "death": return P, []
    bd = b.bone(k, t, lambda v: (v[:, 1] > 1.2) & (v[:, 1] < 2.4) & (abs(v[:, 0]) < .62) & (abs(v[:, 2]) < .8)); o, tip = [], []; body = RED if boss else IRON
    for s in ((-.30, .30, -.58, .58) if boss else (-.26, .26)):
        h = 3.40 if abs(s) < .4 else 3.05; x, y = np.array((s, 2.0, -.62 if abs(s) < .4 else -.42)), np.array((s * 1.18, h, -.86 if abs(s) < .4 else -.62)); u = (y - x) / np.linalg.norm(y - x)
        o += [tube(x, y, .10, DARK), tube(y - u * .16, y + u * .05, .145, COPPER), tube(y + u * .05, y + u * .07, .10, FIRE, mat=2), ring(x, y, .35, .115, BRASS), ring(x, y, .6, .115, BRASS)]; tip.append(y + u * .05)
    o += [ball((0, 1.95, -.52), .44, body, sq=(1.1, 1.05, .75)), tube((0, 1.95, -.75), (0, 1.95, -.90), .20, DARK), tube((0, 1.95, -.89), (0, 1.95, -.92), .15, FIRE, mat=2)]
    z = .84; R = .27 if boss else .21; o += [tube((0, 2.06, z - .2), (0, 2.04, z + .05), R + .05, BRASS), tube((0, 2.04, z + .04), (0, 2.04, z + .07), R, FIRE, mat=2)] + [tube((s * R * .5, 2.04 - R, z + .08), (s * R * .5, 2.04 + R, z + .08), .022, DARK) for s in (-1, 0, 1)] + rivets((0, 2.04, z + .04), (0, 2.04, z + .09), R + .06, 9, DARK)
    P += ride(o, bd); return P, [bd[0] @ x + bd[1] for x in tip]


# ------------------------------------------------------------------ sheets
def anims(b, look, fn, **kw): return lambda k, t: fn(b, k, t, look, **kw)


def turn(P, tips, d):
    a = np.radians(d * 45); f = np.array([np.cos(a), np.sin(a)]); R = np.array([[f[1], 0, f[0]], [0, 1, 0], [-f[0], 0, f[1]]]); return [dict(p, v=np.asarray(p["v"]) @ R.T, n=np.asarray(p["n"]) @ R.T) for p in P], [R @ np.asarray(x) for x in tips]


def steam(im, r, tips, t, loop, size):
    """Little puffs that leave the chimneys."""
    H, W = im.shape[:2]; yy, xx = np.mgrid[0:H, 0:W]; A = np.zeros((H, W), "f4"); M = r.M
    for n, x in enumerate(tips):
        q = M @ np.array([*x, 1.]); px, py = (q[0] + 1) * W / 2, (1 - q[1]) * H / 2
        for i in range(3):
            a = (t + i / 3. + n * .17) % 1. if loop else min(1., t * .8 + i / 3.); s = size * (.45 + 1.15 * a); A = np.maximum(A, .62 * np.sin(np.pi * min(1, a * 1.0 + .06)) ** .8 * np.exp(-(((xx - px - size * 1.5 * a * a) ** 2 + (yy - py + size * 3.6 * a) ** 2) / (s * s)) ** 1.1))
    a0 = im[..., 3]; o = A + a0 * (1 - A); c = np.array([.86, .87, .90]); rgb = (c * A[..., None] + im[..., :3] * (a0 * (1 - A))[..., None]) / np.maximum(o, 1e-4)[..., None]; return np.dstack([rgb, o])


def sheet(name, fn, frames, ppu, res, puff, fps, test=False, big=(330, 330), cap=(170, 170)):
    foot = (big[0] * .42, big[1] * .66); r = render.Renderer(*big, ppu * res, foot); J, C = {}, {}
    for i, (k, n) in enumerate(frames.items()):
        J[k] = dict(row=i * 8, n=n, fps=fps[k], loop=k in ("idle", "walk"))
        for d in ((2, 1, 7, 4) if test else range(8)):
            for c in range(n):
                if test and c not in (0, n // 2): continue
                t = c / n if J[k]["loop"] else c / (n - 1); P, tips = fn(k, t); P, tips = turn(P, tips, d); im = steam(r.draw(P, .5), r, tips, t, J[k]["loop"], puff * res); q = (im * 255).clip(0, 255).astype("u1"); q[q[..., 3] < 8] = 0; C[i * 8 + d, c] = q
    u = np.max([q[..., 3] for q in C.values()], 0) > 0; x = np.where(u.any(0))[0]; y = np.where(u.any(1))[0]; x0, x1, y0, y1 = max(x[0] - 1, 0), x[-1] + 2, max(y[0] - 1, 0), y[-1] + 2
    X = int(foot[0] - cap[0] * .46); Y = int(foot[1] - cap[1] * .78); x0, x1, y0, y1 = max(x0, X), min(x1, X + cap[0]), max(y0, Y), min(y1, Y + cap[1])      # far tips and splinters fade at the edge of the cell
    e = lambda n: np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / 7., 0, 1); fade = np.outer(e(y1 - y0), e(x1 - x0))
    for q in C.values(): q[y0:y1, x0:x1, 3] = q[y0:y1, x0:x1, 3] * fade
    w, h = x1 - x0, y1 - y0; cols = max(frames.values())
    print(name, "cell", w, h, "sheet", w * cols, h * 32, "CLIPPED" if x[0] == 0 or y[0] == 0 or x[-1] == big[0] - 1 or y[-1] == big[1] - 1 else "")
    if test: T = [q[y0:y1, x0:x1] for q in C.values()]; Image.fromarray(np.vstack([np.hstack(T[i:i + 8]) for i in range(0, len(T), 8)])).save(f"/tmp/cy_{name}.png"); return
    S = np.zeros((h * 32, w * cols, 4), "u1")
    for (i, c), q in C.items(): S[i * h:(i + 1) * h, c * w:(c + 1) * w] = q[y0:y1, x0:x1]
    Image.fromarray(S).save(OUT + name + ".png"); json.dump(dict(cell=[int(w), int(h)], foot=[int(round(foot[0] - x0)), int(round(foot[1] - y0))], anims=J, res=res), open(OUT + name + ".json", "w"), separators=(",", ":"))


FPS = dict(idle=7, walk=12, attack=12, death=12); STD = dict(idle="standing", walk="walking", attack="attacking", death="dying")


def main():
    a = [x for x in sys.argv[1:] if x != "--test"]; test = "--test" in sys.argv; root, only = a[0], a[1:]; ok = lambda n: not only or n in only
    if ok("c_levy"): b = Body(root, "guard", STD); sheet("c_levy", anims(b, STEEL, human), dict(idle=8, walk=8, attack=9, death=9), 41, 1.4, 4.5, FPS, test, (330, 330), (184, 178))
    if ok("c_coil"): b = Body(root, "archer", STD); sheet("c_coil", anims(b, RUST, human, stack=.30, plates=COPPER, helm=IRON), dict(idle=8, walk=8, attack=10, death=9), 40, 1.4, 4.5, FPS, test, (330, 330), (184, 178))

    if ok("c_charger"): b = Body(root, "horseman", STD); sheet("c_charger", lambda k, t: rider(b, k, t), dict(idle=8, walk=8, attack=9, death=9), 37, 1.3, 5, FPS, test, (400, 400), (250, 250))
    if ok("c_walker"): b = Body(root, "battle_machine", dict(STD, attack="attacking2")); sheet("c_walker", lambda k, t: walker(b, k, t), dict(idle=8, walk=8, attack=10, death=10), 16.85, 2.51, 2.8, FPS, test, (400, 380), (195, 195))
    if ok("ilam"): b = Body(root, "battle_machine", STD); sheet("ilam", lambda k, t: walker(b, k, t, True), dict(idle=8, walk=8, attack=10, death=10), 16.8, 2.915, 3.0, FPS, test, (600, 560), (276, 236))


if __name__ == "__main__": main()
