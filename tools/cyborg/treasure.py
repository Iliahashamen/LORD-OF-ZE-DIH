"""Treasures that lie in the wild, and their icons.
xvfb-run -a python3 tools/cyborg/treasure.py [--test]"""
from gob_houses import *
UI = os.path.join(B, "../ui/icons/")
IRON_, BLOOD, SKIN = (.50, .52, .56), (.62, .10, .08), (.82, .76, .62)


def arc(c, r, a, b, n=16): return [A(*c) + A(np.cos(t) * r, np.sin(t) * r, 0) for t in np.linspace(a, b, n)]
def snake(P, r, col, mat=1): return [tube(p, q, r, col, k=14, mat=mat) for p, q in zip(P, P[1:])] + [ball(p, r, col, mat, 10) for p in P[1:-1]]


def coins(c, n, R, seed=1):
    r_ = np.random.default_rng(seed); o = []
    for i in range(n): t, q = r_.uniform(0, 6.28), np.sqrt(r_.random()) * R; p = A(*c) + A(np.cos(t) * q, .03 + .10 * (1 - q / R) * r_.random() * 2, np.sin(t) * q * .8); d = A(r_.uniform(-.4, .4), 1, r_.uniform(-.2, .7)); d /= np.linalg.norm(d); o.append(tube(p, p + d * .045, .13, GOLD, k=14))
    return o


def magnet(big=False):
    c = (0, .92, 0); P = [A(-.52, .30, 0)] + arc(c, .52, np.pi, 0) + [A(.52, .30, 0)]; o = snake(P[1:-1], .20, BLOOD) + [tube(P[0] + A(0, .22, 0), P[1], .20, BLOOD), tube(P[-1] + A(0, .22, 0), P[-2], .20, BLOOD), tube(P[0] - A(0, .05, 0), P[0] + A(0, .24, 0), .205, (.86, .88, .92)), tube(P[-1] - A(0, .05, 0), P[-1] + A(0, .24, 0), .205, (.86, .88, .92))]
    r_ = np.random.default_rng(4)
    for i in range(9): x = (-.52, .52)[i % 2] + r_.uniform(-.24, .24); p = A(x, .16 + r_.uniform(-.08, .16), .16 + r_.uniform(0, .12)); d = A(r_.uniform(-.6, .6), r_.uniform(-.2, .6), 1); d /= np.linalg.norm(d); o.append(tube(p, p + d * .04, .12, GOLD, k=14))
    return o + coins((0, 0, .1), 26, .95) + ([] if big else rocks((0, 0, -.1), (.8, .4, .10), 5, seed=3))


def drum(big=False):
    o = [tube((0, .12, 0), (0, .98, 0), .66, (.36, .20, .13), .70, 28, 3), tube((0, .98, 0), (0, 1.02, 0), .70, SKIN, .66, 28, 4)] + [tube((0, y, 0), (0, y + .10, 0), .72, BLOOD, k=28, mat=7) for y in (.88, .12)]
    for i in range(14): t = i * 2 * np.pi / 14; u = t + np.pi / 14; o += [beam((np.cos(t) * .72, .90, np.sin(t) * .72), (np.cos(u) * .70, .20, np.sin(u) * .70), .018, ROPE), beam((np.cos(u) * .70, .20, np.sin(u) * .70), (np.cos(u + np.pi / 14) * .72, .90, np.sin(u + np.pi / 14) * .72), .018, ROPE), ball((np.cos(t) * .73, .93, np.sin(t) * .73), .035, GOLD, 1, 6)]
    for a, b in (((-.75, 1.12, .25), (.28, 1.10, -.10)), ((.80, 1.16, .30), (-.20, 1.10, .20))): o += [beam(a, b, .035, WOOD), ball(b, .10, SKIN, 7, 10)]
    return o + [ball((0, .52, .66), .17, SKIN, 4, 12, (1, 1, .5))] + [ball((s * .06, .54, .74), .04, (.05, .03, .03), 4, 6) for s in (-1, 1)]


def bottle(big=False):
    g = (.16, .42, .20); o = [lathe((0, 0, 0), [(.02, .02), (.40, .02), (.44, .10), (.44, .85), (.38, 1.02), (.18, 1.22), (.15, 1.60), (.19, 1.62), (.19, 1.70), (.02, 1.70)], g, 1, 28, wob=.004), tube((0, 1.66, 0), (0, 1.84, 0), .13, (.62, .46, .30), .11, 12, 4), tube((0, .30, 0), (0, .74, 0), .452, (.82, .74, .56), k=28, mat=4, cap=False)]
    for s in (-1, 1): o += [beam((s * .13, .62, .455), (-s * .13, .42, .455), .022, BLOOD)]
    o += [ball((-.24, .92, .30), .05, (.85, 1., .88), 2, 8, (.6, 2.2, .5))]
    return [dict(q, v=(np.asarray(q["v"]) @ np.array([[np.cos(.2), np.sin(.2), 0], [-np.sin(.2), np.cos(.2), 0], [0, 0, 1]]).T).astype("f4"), n=np.asarray(q["n"]) @ np.array([[np.cos(.2), np.sin(.2), 0], [-np.sin(.2), np.cos(.2), 0], [0, 0, 1]]).T) for q in o] + rocks((0, 0, .1), (.7, .4, .14), 7, seed=5)


def cursed(big=False):
    w, h, d = .78, .55, .48; dk = (.22, .13, .12); o = [plank((-w, .04 + h * (i + .5) / 4, z), (w, .04 + h * (i + .5) / 4, z), h / 4 * .95, .06, tuple(np.array(dk) * (.9 + .15 * (i % 2))), (0, 0, 1)) for i in range(4) for z in (d, -d)] + [plank((x, .04 + h * .5, -d), (x, .04 + h * .5, d), h, .06, dk, (1, 0, 0)) for x in (-w, w)]
    for i in range(7): t = np.pi * (i + .5) / 7; y, z = np.sin(t) * .38 + h + .05, np.cos(t) * d; tl = A(0, .16, -.12); o.append(plank(A(-w, y, z) + tl, A(w, y, z) + tl, .24, .06, tuple(np.array(dk) * (.85 + .18 * (i % 2))), (0, np.sin(t), np.cos(t))))
    for x in (-.55, .55): o += [plank((x, .02, d + .04), (x, h + .06, d + .04), .10, .04, IRON_, (0, 0, 1))] + snake([A(x, np.sin(t) * .43 + h + .20, np.cos(t) * (d + .03) - .12) for t in np.linspace(0, np.pi, 9)], .045, IRON_)
    o += [tube((-w * .9, h + .10, .30), (w * .9, h + .10, .30), .09, (1., .28, .10), k=8, mat=2)]; s = A(0, h + .02, d + .12); o += [ball(s, .20, (.86, .82, .70), 4, 14, (1, 1, .7)), ball(s + A(0, -.17, .02), .12, (.80, .75, .62), 4, 10, (1, .8, .7))] + [ball(s + A(k * .075, .01, .13), .055, (1., .16, .06), 2, 8) for k in (-1, 1)]
    return o + coins((0, 0, .8), 14, .7, 7)


def move_icon():
    """Two arrows around a little house: carry it over."""
    from PIL import ImageDraw
    im = Image.open(UI + "b_house.png").convert("RGBA").resize((288, 288), Image.LANCZOS); W = Image.new("RGBA", (512, 512)); W.alpha_composite(im, (112, 60)); g = ImageDraw.Draw(W)
    P = [(20, 420), (120, 340), (120, 385), (392, 385), (392, 340), (492, 420), (392, 500), (392, 455), (120, 455), (120, 500)]; g.polygon(P, fill=(20, 15, 10, 255)); c = np.mean(P, 0); g.polygon([tuple(c + (np.array(p) - c) * (.93, .72)) for p in P], fill=(236, 190, 92, 255)); W.resize((128, 128), Image.LANCZOS).save(UI + "move.png")


if __name__ == "__main__":
    test = "--test" in sys.argv; j = json.load(open(B + "buildings.json")); T = []
    for n, f, ppu in (("magnet", magnet, 27), ("drum", drum, 27), ("bottle", bottle, 28), ("cursed", cursed, 28)):
        big, foot = (220, 200), (90, 130); r = render.Renderer(big[0], big[1], ppu * Z, foot, ss=4); q = (r.draw(f(), .5) * 255).clip(0, 255).astype("u1"); q[q[..., 3] < 6] = 0; ys, xs = np.where(q[..., 3] > 0); c = q[ys.min():ys.max() + 1, xs.min():xs.max() + 1]; T.append(Image.fromarray(c))
        if not test: hd.save(hd.steps(c.copy()), "buildings/loot_" + n, 88); j["loot_" + n] = dict(foot=[float(foot[0] - xs.min()) / Z, float(foot[1] - ys.min()) / Z], size=[c.shape[1] / Z, c.shape[0] / Z], res=Z)
        r = render.Renderer(400, 400, 160, (200, 290), ss=3, pitch=24.); q = r.draw(f(True), 0.); a = q[..., 3]; ys, xs = np.where(a > .02); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1; s = max(y1 - y0, x1 - x0); I = Image.new("RGBA", (s + 24, s + 24)); body = Image.fromarray((q[y0:y1, x0:x1] * 255).clip(0, 255).astype("u1")); I.paste(body, ((s + 24 - body.width) // 2, (s + 24 - body.height) // 2))
        al = np.asarray(I)[..., 3].astype("f4") / 255; e = np.clip(gf(al, 4.5) * 3.2, 0, 1); O = np.zeros((*al.shape, 4), "u1"); O[..., :3] = (18, 14, 10); O[..., 3] = (e * 255).astype("u1"); O = Image.fromarray(O); O.alpha_composite(I); O = O.resize((128, 128), Image.LANCZOS); T.append(O)
        if not test: O.save(UI + f"bo_{n}.png")
    if not test: json.dump(j, open(B + "buildings.json", "w"), separators=(",", ":")); move_icon(); T.append(Image.open(UI + "move.png"))
    S = Image.new("RGB", (sum(t.width + 12 for t in T), 190), (190, 200, 214)); x = 0
    for t in T: S.paste(t, (x, 180 - t.height), t); x += t.width + 12
    S.save("/tmp/look/loot.png")
