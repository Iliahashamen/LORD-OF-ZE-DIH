"""Goblins of NEW AMSTERDAM. Base bodies: MegaGlest megapack (CC BY-SA 3.0), rebuilt here: small green people with big heads, ears and noses.
xvfb-run -a python3 tools/cyborg/goblins.py <.../megapack/factions> [unit ...] [--test]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build import *
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import hd
from PIL import Image
SKIN, NOSE, EYE, HIDE, PLUM, WOOD, BONE = (.36, .50, .20), (.46, .52, .22), (1., .86, .25), (.44, .31, .20), (.46, .25, .42), (.42, .28, .17), (.86, .82, .68)
STEELY = (.62, .64, .66)


class Man(Body):
    """A body from files with any names. Only the biggest mesh is the man, the rest is what he carries."""
    def __init__(s, d, files):
        s.m = {k: [q for q in g3d.load(f"{d}/{f}.g3d") if q["v"].size and q["tex"] is not None] for k, f in files.items()}; s.ref = s.main(s.m["idle"]); s.map = {}; s.tex = {}
        for k, m in s.m.items():
            q = s.main(m); n = min(len(q["uv"]), len(s.ref["uv"]))
            if len(q["uv"]) == len(s.ref["uv"]): s.map[k] = (np.arange(n),) * 2; continue
            f = lambda r: [tuple(np.round(x, 4)) for x in r["uv"]]; I, J = [], []
            for a, b, n in difflib.SequenceMatcher(None, f(s.ref), f(q), False).get_matching_blocks(): I += range(a, a + n); J += range(b, b + n)
            s.map[k] = (np.array(I), np.array(J))


def grey(t):
    """Only light and dark of the old skin: the colours come from the vertices."""
    a = t[..., :3].astype("f4") / 255; l = (a @ np.array([.36, .52, .12], "f4")) ** .62; l = l / max(l.mean(), .05) * .62; l = gf(l, .6); return np.dstack([(np.clip(l, 0, 1)[..., None] * 255).astype("u1").repeat(3, 2), t[..., 3]])


def paint(v, cloth, legs):
    """Colour by place on the body: green head and arms, a jerkin, dark legs, bare green feet."""
    x, y = np.abs(v[:, 0]), v[:, 1]; c = np.tile(np.array(cloth, "f4"), (len(v), 1)); s = lambda a, b, q: np.clip((q - a) / (b - a), 0, 1)[:, None]
    c = c * (1 - s(.98, .90, y)) + np.array(legs) * s(.98, .90, y); c = c * (1 - s(.22, .14, y)) + np.array(SKIN) * .8 * s(.22, .14, y)
    arm = s(.255, .30, x) * s(.55, .62, y); c = c * (1 - arm) + np.array(SKIN) * arm; hd_ = s(1.66, 1.72, y) * s(.24, .20, x); c = c * (1 - hd_) + np.array(SKIN) * hd_; return np.hstack([c * 1.32, np.ones((len(v), 1))]).astype("f4")


BIG = 1.95      # how much bigger the head is


SQUAT = np.array([1.10, .84, 1.10])


def goblin(b, k, t, cloth=HIDE, legs=(.25, .20, .18), hat=None, extra=None, back=None):
    P = []; I, J = b.map[k]; ref = b.ref["v"][0]; H = ref[(ref[:, 1] > 1.74) & (abs(ref[:, 0]) < .2)]; c0 = (H.min(0) + H.max(0)) / 2; neck = np.array([c0[0], 1.70, c0[2] - .02]); R, T = b.bone(k, t, HEAD)
    for q in b.m[k]:
        v, n = b.at(q, "v", t).copy(), b.at(q, "n", t); tex = b.skin(q["tex"], ("grey", grey))
        if q is b.main(b.m[k]):
            w = np.zeros(len(v)); w[J] = np.clip((ref[I][:, 1] - 1.66) / .10, 0, 1) * (np.abs(ref[I][:, 0]) < .24); nk = R @ neck + T; v = nk + (v - nk) * (1 + (BIG - 1) * w[:, None])
            col = np.tile(np.array([*cloth, 1.], "f4") * [1.5, 1.5, 1.5, 1], (len(v), 1)); col[J] = paint(ref[I], cloth, legs); P.append(dict(v=v.astype("f4"), n=n, uv=q["uv"], ix=q["ix"], tex=tex, col=col, mat=0))
        else: P.append(dict(v=v.astype("f4"), n=n, uv=q["uv"], ix=q["ix"], tex=tex, col=(.80, .66, .50, 1), mat=0))
    g = lambda x, y, z: neck + (np.array([c0[0] + x, y, c0[2] + z]) - neck) * BIG           # points on the grown head, given on the old one
    fz = H[:, 2].max() - c0[2]; my = c0[1] - .02; o = []
    for s in (-1, 1):                                                                       # ears, eyes
        o += [tube(g(s * .07, my, -.01), g(s * .25, my + .07, -.06), .085, SKIN, .012, 10, 3), tube(g(s * .09, my + .003, .012), g(s * .22, my + .063, -.035), .05, (.30, .40, .16), .006, 8, 3)]
        o += [ball(g(s * .044, my + .036, fz - .022), .050, EYE, 2, 8), ball(g(s * .042, my + .036, fz + .004), .021, (.08, .05, .02), 2, 6)]
    o += [tube(g(0, my + .015, fz - .03), g(0, my - .012, fz + .080), .062, NOSE, .034, 10, 3), ball(g(0, my - .014, fz + .080), .046, NOSE, 3, 8)]
    o += [tube(g(s * .032, my - .085, fz - .012), g(s * .036, my - .052, fz + .006), .014, BONE, .004, 6, 3) for s in (-1, 1)]
    if hat == "hood": o += [ball(g(0, my + .050, -.03), .275, tuple(np.array(cloth) * .75), 3, 14, (1, .92, 1)), tube(g(0, my + .13, -.06), g(0, my + .21, -.20), .16, tuple(np.array(cloth) * .75), .02, 10, 3)]
    if hat == "pot": o += [ball(g(0, my + .065, -.015), .275, (.44, .45, .48), 1, 14, (1, .75, 1)), tube(g(0, my + .06, -.01), g(0, my + .072, -.01), .31, (.33, .34, .37), k=18)]
    if hat == "goggles": o += [tube(g(s * .045, my + .035, fz - .02), g(s * .045, my + .035, fz + .025), .056, BRASS, k=10) for s in (-1, 1)] + [tube(g(s * .045, my + .035, fz + .02), g(s * .045, my + .035, fz + .03), .040, (.45, .95, .55), mat=2, k=10) for s in (-1, 1)] + [ball(g(0, my + .065, -.03), .27, (.30, .20, .13), 3, 12, (1, .8, 1))]
    P += ride(o, (R, T)); ch = b.bone(k, t, CHEST)
    if back: P += ride(back(), ch)
    if extra: P += extra(b, k, t)
    return [dict(p, v=(np.asarray(p["v"]) * SQUAT).astype("f4")) for p in P], []


def hand(b, k, t, side=-1):
    """Bone of the hand and where the hand is in the first picture. side -1: his right."""
    v = b.ref["v"][0]; m = lambda q: (q[:, 0] * side > .30) & (q[:, 1] > .62) & (q[:, 1] < 1.18); f = v[m(v)]; lo = f[f[:, 1] < np.quantile(f[:, 1], .3)].mean(0); return b.bone(k, t, m), lo


def club(b, k, t):
    B, p = hand(b, k, t); return ride([tube(p + (0, -.02, -.10), p + (0, .10, .62), .040, WOOD, .055, 8, 3), tube(p + (0, .085, .50), p + (0, .115, .72), .10, STEELY, .02, 4), tube(p + (0, .30, .60), p + (0, -.09, .60), .085, STEELY, .01, 4)], B)


def spears():
    o = []
    for i, x in enumerate((-.12, 0, .11)): a, c = np.array((x, .62, -.24)), np.array((x * 2.4 + .1, 2.42 + .1 * i, -.34)); o += [tube(a, c, .024, WOOD, k=6, mat=3), tube(c, c + (c - a) / np.linalg.norm(c - a) * .22, .05, STEELY, .003, 6)]
    return o + [tube((0, .72, -.25), (0, 1.35, -.26), .15, HIDE, k=12, mat=3)]


def spear(b, k, t):
    if k == "death": return []
    B, p = hand(b, k, t); return ride([tube(p + (0, -.10, -.75), p + (0, .10, .85), .026, WOOD, k=6, mat=3), tube(p + (0, .10, .85), p + (0, .13, 1.10), .055, STEELY, .003, 6)], B)


def bomb(b, k, t):
    if k == "death" or k == "attack" and .52 < t < .9: return []
    B, p = hand(b, k, t); c = p + (0, -.10, .08); return ride([ball(c, .165, (.14, .14, .17), 1, 14), tube(c + (0, .13, 0), c + (0, .2, .02), .05, (.3, .3, .33)), tube(c + (0, .19, .02), c + (.04, .30, .05), .016, WOOD, k=6, mat=3), ball(c + (.04, .32, .05), .045, FIRE, 2, 8)], B)


def keg(): return [tube((0, .92, -.30), (0, 1.55, -.32), .19, (.40, .20, .13), k=14, mat=3)] + [ring((0, .92, -.30), (0, 1.55, -.32), q, .20, (.24, .24, .26)) for q in (.12, .5, .88)] + [ball((.24, 1.15, -.27), .10, (.14, .14, .17)), ball((-.23, 1.05, -.25), .09, (.14, .14, .17))]


def boar(pig, rid):
    """A goblin on an angry boar. The pig has no attack of its own: it runs and butts."""
    ref = pig.ref["v"][0]; Z = 2.35
    def fn(k, t):
        kk, tt = ("walk", (t * 2) % 1.) if k == "attack" else (k, t); q = pig.main(pig.m[kk]); v = pig.at(q, "v", tt) * Z; n = pig.at(q, "n", tt); jab = np.sin(np.pi * min(1, t * 1.25)) if k == "attack" else 0; v = v + np.array([0, .12 * jab, .55 * jab])
        B_ = lambda x: np.dstack([(np.clip((x[..., :3].astype("f4") / 255).mean(2, keepdims=True) ** .7 * np.array([.62, .46, .36]), 0, 1) * 255).astype("u1"), x[..., 3]]); P = [dict(v=(pig.at(o, "v", tt) * Z + [0, .12 * jab, .55 * jab]).astype("f4"), n=pig.at(o, "n", tt), uv=o["uv"], ix=o["ix"], tex=pig.skin(o["tex"], ("boar", B_)), mat=0) for o in pig.m[kk]]
        I, J = pig.map[kk]; hm = ref[I][:, 2] > .38; hR, hT = fit(ref[I][hm].astype(float) * Z, v[J][hm].astype(float)); h = ref[ref[:, 2] > .38] * Z; c = (h.min(0) + h.max(0)) / 2; o = []
        for s in (-1, 1): o += [tube(c + (s * .13, -.12, .30), c + (s * .24, .13, .46), .055, BONE, .006, 8, 3), ball(c + (s * .17, .16, .10), .035, (1., .3, .1), 2, 6)]
        o += [tube((0, 1.70 + .03 * i, .55 - .32 * i), (0, 1.98 - .06 * abs(i - 1), .40 - .34 * i), .07, (.17, .12, .11), .004, 5, 3) for i in range(5)]; P += ride(o[:4], (hR, hT))
        bm = (ref[I][:, 2] < .25) & (ref[I][:, 2] > -.4) & (ref[I][:, 1] > .3); bR, bT = fit(ref[I][bm].astype(float) * Z, v[J][bm].astype(float)); top = ref[(np.abs(ref[:, 2]) < .2)][:, 1].max() * Z
        P += ride([ball((0, top - .06, -.1), .30, (.40, .16, .14), 3, 12, (1.05, .35, 1.1))], (bR, bT))
        P += ride([ball((0, top - .30, -.30), .40, (.27, .19, .14), 3, 16, (1.0, .92, 2.15))], (bR, bT))
        g, _ = goblin(rid, "attack" if k == "attack" else "idle", t if k == "attack" else 0, PLUM, (.30, .22, .2), "pot", spear if k != "death" else None); S = np.array([1., 1., 1.]); off = np.array([0, top - .86, -.12]); L = []
        for p in g:                                                                        # his legs go down both sides of the saddle
            u = np.asarray(p["v"], "f8").copy(); low = np.clip((.95 - u[:, 1]) / .5, 0, 1); u[:, 0] += np.sign(u[:, 0] + 1e-6) * low * .30; u[:, 1] += low * .30; u[:, 2] += low * .28; L.append(dict(p, v=((u * S + off) @ bR.T + bT).astype("f4")))
        return P + L, []
    return fn


def beast(b):
    moss = lambda x: np.dstack([(np.clip((x[..., :3].astype("f4") / 255).mean(2, keepdims=True) ** .72 * 1.25 * np.array([.70, .80, .46]) + x[..., :3] / 255. * .28, 0, 1) * 255).astype("u1"), x[..., 3]])
    return lambda k, t: ([dict(v=b.at(q, "v", t), n=b.at(q, "n", t), uv=q["uv"], ix=q["ix"], tex=b.skin(q["tex"], ("moss", moss)), mat=0) for q in b.m[k]], [])


def junk(m, keep, rid):
    """The scrap thrower: a wooden arm on wheels with a goblin sitting on it."""
    def fn(k, t):
        out = []
        for i, q in enumerate(m.m[k]):
            if len(q["uv"]) != keep: continue
            out.append(dict(v=m.at(q, "v", t), n=m.at(q, "n", t), uv=q["uv"], ix=q["ix"], tex=q["tex"], col=(1.35, 1.2, 1.0, 1), mat=0))
        v = np.vstack([o["v"] for o in out]); y = np.clip(v[:, 1].max(), 0, 9); g, _ = goblin(rid, "attack" if k == "attack" else "idle", t, (.52, .40, .18), hat="pot") if k != "death" else ([], [])
        out += [dict(p, v=(np.asarray(p["v"]) * .8 + [.95, 0, -.55]).astype("f4")) for p in g]; return out, []
    return fn


def mute(q, k=.74):
    """The quiet colours of the rest of the game."""
    c = q[..., :3].astype("f4"); l = c @ np.array([.35, .5, .15], "f4"); q[..., :3] = (l[..., None] + (c - l[..., None]) * k).clip(0, 255); return q


def sheet2(name, fn, frames, ppu, fps, test, big=(330, 330), res=2., ground=.5):
    r = render.Renderer(int(big[0] * res / 2), int(big[1] * res / 2), ppu * res, (big[0] * .42 * res / 2, big[1] * .66 * res / 2)); foot = r.foot; J, C = {}, {}
    for i, (k, n) in enumerate(frames.items()):
        J[k] = dict(row=i * 8, n=n, fps=fps[k], loop=k in ("idle", "walk", "work"))
        for d in ((2, 1, 7, 4) if test else range(8)):
            for c in range(n):
                if test and c not in (0, n // 2): continue
                P, _ = fn(k, c / n if J[k]["loop"] else c / (n - 1)); P, _ = turn(P, [], d); q = (np.nan_to_num(r.draw(P, ground)) * 255).clip(0, 255).astype("u1"); q[q[..., 3] < 8] = 0; q = mute(q); C[i * 8 + d, c] = q
    u = np.max([q[..., 3] for q in C.values()], 0) > 0; x = np.where(u.any(0))[0]; y = np.where(u.any(1))[0]; print(name, x[0], x[-1], y[0], y[-1], r.w, r.h, "CLIPPED" if x[0] == 0 or y[0] == 0 or x[-1] == r.w - 1 or y[-1] == r.h - 1 else "")
    if test: T = [q[y[0]:y[-1] + 1, x[0]:x[-1] + 1] for q in C.values()]; T += [T[0] * 0] * (-len(T) % 8); Image.fromarray(np.vstack([np.hstack(T[i:i + 8]) for i in range(0, len(T), 8)])).save(f"/tmp/gob_{name}.png"); return
    hd.write(name, C, foot, J, res)


FP = dict(idle=6, walk=12, attack=11, death=11, work=9); FR = dict(idle=6, walk=8, attack=8, death=7)


def main():
    a = [x for x in sys.argv[1:] if x != "--test"]; test = "--test" in sys.argv; F, only = a[0], a[1:]; ok = lambda n: not only or n in only; D = lambda f, u: f"{F}/{f}/units/{u}/models"
    th = lambda: Man(D("indian", "axe_thrower"), dict(idle="worker_standing", walk="worker_walking", attack="worker_attacking", death="worker_dying"))
    if ok("g_cutter"): b = Man(D("indian", "stickfighter"), dict(idle="swordman_standing", walk="swordman_walking", attack="swordman_attacking", death="swordman_dying")); sheet2("g_cutter", lambda k, t: goblin(b, k, t, HIDE, extra=club), FR, 27, FP, test, (290, 290))
    if ok("g_spear"): b1 = th(); sheet2("g_spear", lambda k, t: goblin(b1, k, t, PLUM, hat="hood", extra=spear, back=spears), FR, 27, FP, test, (310, 310))
    if ok("g_bomber"): b2 = th(); sheet2("g_bomber", lambda k, t: goblin(b2, k, t, (.52, .40, .18), hat="goggles", extra=bomb, back=keg), FR, 27, FP, test, (290, 290))
    if ok("g_boar"): pig = Man(D("norsemen", "wild_sow"), dict(idle="pig_standing", walk="pig_walking", death="pig_dying")); r_ = th(); sheet2("g_boar", boar(pig, r_), FR, 25, FP, test, (340, 340))
    if ok("g_beast"): m = Man(D("magic", "behemoth"), dict(idle="behemoth_standing", walk="behemoth_walking", attack="behemoth_attacking", death="behemoth_dying")); sheet2("g_beast", beast(m), FR, 17, FP, test, (330, 330))
    if ok("g_junk"): j = Man(D("romans", "catapult"), dict(idle="catapult_idle", walk="catapult_walk", attack="catapult_attack", death="catapult_die")); sheet2("g_junk", junk(j, 1121, th()), dict(idle=1, walk=8, attack=8, death=6), 24, FP, test, (300, 300))
    if ok("g_worker"): w = Man(D("indian", "worker"), dict(idle="worker_standing", walk="worker_walking", work="worker_harversting_wood")); sheet2("g_worker", lambda k, t: goblin(w, k, t, (.40, .33, .22), hat=None), dict(idle=6, walk=8, work=9), 27, FP, test, (240, 240))


if __name__ == "__main__": main()
