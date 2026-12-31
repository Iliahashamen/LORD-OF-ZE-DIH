"""Buildings of the cyborgs: furnace hall, workshop, tower and boiler house.  xvfb-run -a python3 tools/cyborg/houses.py <.../tech/units> [--test]"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build import *
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import hd
B = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../assets/buildings/")
Z = 2          # picture pixels per point of the map
SOOT = (.30, .27, .26)


def model(root, u, look, an=0., tint=None):
    c, s = np.cos(an), np.sin(an); R = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]); o = []
    for q in g3d.load(f"{root}/{u}/models/{u}.g3d"):
        if q["v"].size and q["tex"] is not None and q["v"].shape[1] > 35: o.append(dict(v=q["v"][0] @ R.T, n=q["n"][0] @ R.T, uv=q["uv"], ix=q["ix"], tex=look(q["tex"]), mat=6))
    return o


def soot(t, tint=(.78, .74, .72), warm=(.62, .36, .24), k=.62): q = ironize(t, tint, warm, k, .9); a = q[..., :3].astype("f4"); g = t[..., 1].astype(int) > np.maximum(t[..., 0], t[..., 2]).astype(int) + 8; a[g] = a[g].mean(-1, keepdims=True) * np.array([.9, .8, .74]); return np.dstack([a.clip(0, 255).astype("u1"), t[..., 3]])


def chimney(x, z, y0, y1, r, top=COPPER, col=DARK):
    p, q = np.array((x, y0, z), float), np.array((x, y1, z), float); return [tube(p, q, r * 1.12, col, r, k=20), tube(q - (0, r * .9, 0), q + (0, r * .1, 0), r * 1.32, top, k=20), tube(q + (0, r * .1, 0), q + (0, r * .12, 0), r * .9, FIRE, mat=2, k=20)] + [ring(p, q, t, r * 1.18, BRASS, 20) for t in (.25, .5, .72)]


def door(x, y, z, r, an=0., bars=4):
    d = np.array([np.sin(an), 0, np.cos(an)]); a = np.array([d[2], 0, -d[0]]); c = np.array((x, y, z), float); o = [tube(c - d * .12, c + d * .03, r * 1.22, BRASS, k=22), tube(c + d * .02, c + d * .045, r, FIRE, mat=2, k=22)]
    for i in range(bars): s = (i + .5) / bars * 2 - 1; h = r * np.sqrt(max(0, 1 - s * s)); o.append(tube(c + a * s * r + d * .06 - (0, h, 0), c + a * s * r + d * .06 + (0, h, 0), r * .06, DARK, k=6))
    return o + [ball(c + d * .035 + (a * np.cos(t) + np.array((0, 1, 0)) * np.sin(t)) * r * 1.12, r * .07, DARK, k=6) for t in np.arange(12) * np.pi / 6]


def tank(p, q, r, col=IRON, n=3): return [tube(p, q, r, col, k=24), ball(p, r, col, k=16, sq=(.5, 1, 1) if abs(q[0] - p[0]) > abs(q[1] - p[1]) else (1, .5, 1)), ball(q, r, col, k=16, sq=(.5, 1, 1) if abs(q[0] - p[0]) > abs(q[1] - p[1]) else (1, .5, 1))] + [ring(p, q, (i + .5) / n, r * 1.04, BRASS, 24) for i in range(n)]


def gear(c, r, an=0., col=BRASS, n=12):
    d = np.array([np.sin(an), 0, np.cos(an)]); a = np.array([d[2], 0, -d[0]]); up = np.array((0, 1, 0)); c = np.array(c, float); o = [tube(c - d * .05, c + d * .05, r, col, k=24), tube(c - d * .07, c + d * .07, r * .3, DARK), tube(c + d * .05, c + d * .055, r * .75, tuple(np.array(col) * .55), k=24)]
    return o + [tube(c + (a * np.cos(t) + up * np.sin(t)) * r * .93, c + (a * np.cos(t) + up * np.sin(t)) * r * 1.2, r * .11, col, r * .08, 6) for t in np.arange(n) * 2 * np.pi / n]


def forge(root):
    o = model(root, "blacksmith", soot, -.12) + chimney(-1.45, -.7, 0, 4.7, .30) + chimney(-.72, -1.0, 0, 4.0, .24) + tank((1.0, .62, 1.55), (2.35, .62, 1.55), .46) + door(1.68, .62, 2.0, .24); o += gear((-1.95, 1.35, 1.35), .62, -.2) + gear((-1.25, .62, 1.75), .42, -.2, COPPER, 10)
    return o + [tube((1.0, .9, 1.5), (.3, 2.3, .7), .07, COPPER), tube((2.3, 1.0, 1.5), (2.2, 2.0, .2), .07, COPPER)], [(-1.45, 4.75, -.7), (-.72, 4.05, -1.0)]


def tower(root):
    o = model(root, "defense_tower", lambda t: soot(t, (.62, .64, .70), (.50, .36, .28), .95)); v = np.vstack([q["v"] for q in o]); t = v[:, 1].max(); return o + chimney(-.62, -.62, 0, t + .55, .13) + [ball((0, t + .12, 0), .22, FIRE, 2, 14), tube((0, t - .15, 0), (0, t, 0), .16, DARK), ring((0, t, 0), (0, t + .3, 0), .4, .25, BRASS)] + door(0, 1.25, v[:, 2].max() * .74, .20, bars=3), [(-.62, t + .6, -.62)]


def hall(root):
    o = model(root, "castle", lambda t: soot(t, (.80, .72, .68), k=.78), 0.); top = [(-2.1, 6.4, -1.5), (2.2, 6.4, -1.5), (-1.15, 7.3, -2.2), (1.25, 7.3, -2.2)]
    for i, (x, y, z) in enumerate(top): o += chimney(x, z, 0, y, .42 if i < 2 else .36, COPPER if i < 2 else BRASS)
    o += tank((0, 1.5, -.2), (0, 4.1, -.2), .95, (.46, .27, .20)) + gear((-1.55, 3.3, .75), .5, -.3) + gear((1.6, 3.2, .75), .42, .3, COPPER, 10) + door(0, 3.5, .72, .34)
    return o + door(0, 1.05, 2.05, .74, bars=5) + [tube((s * .95, 3.6, .2), (s * 1.9, 2.4, 1.1), .12, COPPER) for s in (-1, 1)], [(x, y + .1, z) for x, y, z in top]


def hut(root):
    o = tank((-1.0, .95, 0), (1.0, .95, 0), .82, (.40, .30, .27)) + door(0, .82, .80, .34) + chimney(.62, -.2, 1.5, 3.1, .17) + [ball((-.45, 1.72, .1), .22, BRASS), tube((-.45, 1.7, .1), (-.45, 2.15, .1), .06, DARK)]
    for x in (-.8, .8):
        for z in (-.6, .6): o.append(tube((x, 0, z), (x * .92, .6, z * .8), .09, DARK))
    return o + [tube((-1.3, 1.1, .3), (-1.5, .1, .5), .06, COPPER), tube((1.3, 1.1, .2), (1.55, .1, .4), .06, COPPER)], [(.62, 3.2, -.2)]


L = {"cy_forge": (forge, 40, (330, 330), (160, 235)), "cy_tower": (tower, 38, (200, 300), (80, 230)), "cy_hall": (hall, 43, (460, 560), (195, 420)), "cy_hut": (hut, 38, (240, 240), (90, 170))}
if __name__ == "__main__":
    root = [a for a in sys.argv[1:] if a != "--test"][0]; test = "--test" in sys.argv; j = json.load(open(B + "buildings.json")); T = []
    for n, (f, ppu, big, foot) in L.items():
        big, foot = (big[0] * Z, big[1] * Z), (foot[0] * Z, foot[1] * Z); P, tips = f(root); r = render.Renderer(*big, ppu * Z, foot, ss=3); im = r.draw(P, .5); q = (im * 255).clip(0, 255).astype("u1"); q[q[..., 3] < 6] = 0; ys, xs = np.where(q[..., 3] > 0); b = [xs.min(), ys.min(), xs.max() + 1, ys.max() + 1]
        c = q[b[1]:b[3], b[0]:b[2]]; print(n, c.shape, "foot", foot[0] - b[0], foot[1] - b[1], "CLIPPED" if b[0] == 0 or b[1] == 0 or b[2] == big[0] or b[3] == big[1] else ""); T.append(c)
        if not test: hd.save(hd.steps(c.copy()), "buildings/" + n, 82); sm = [[int((q[0] + 1) * big[0] / 2 - foot[0]) // Z, int((1 - q[1]) * big[1] / 2 - foot[1]) // Z] for q in (r.M @ np.array([*t, 1.]) for t in tips)]; j[n] = dict(smoke=sm, foot=[float(foot[0] - b[0]) / Z, float(foot[1] - b[1]) / Z], size=[c.shape[1] / Z, c.shape[0] / Z], res=Z)
    if not test: json.dump(j, open(B + "buildings.json", "w"), separators=(",", ":"))
    o = Image.new("RGB", (sum(c.shape[1] for c in T) + 60, max(c.shape[0] for c in T)), (190, 180, 172)); x = 0
    for c in T: i = Image.fromarray(c); o.paste(i, (x, o.height - i.height), i); x += i.width + 15
    o.save("/tmp/houses.png")
