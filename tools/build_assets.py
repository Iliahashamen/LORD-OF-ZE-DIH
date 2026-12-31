#!/usr/bin/env python3
"""Builds every art file of the RIZHON demo from the handoff package. Re-runnable.
Usage: build_assets.py [fx] [terrain] [buildings] [decor] [units] [check]   (default: all)
Env: LOZD_HANDOFF = handoff folder, LOZD_ART_TMP = temp folder for unzipped source packs."""
import os, re, sys
from multiprocessing import Pool
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from artlib import *

ROOT = os.path.dirname(OUT)


# ------------------------------------------------------------------ FX
def frames_of(png):
    j = json.load(open(png[:-4] + ".json")); im = Image.open(png).convert("RGBA")
    return {k: [im.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])) for f in v["frames"]] for k, v in j["animations"].items()}


def sheet(name, fr, cols, fps, colors=0):
    w, h = fr[0].size; n = len(fr); im = Image.new("RGBA", (w * cols, h * -(-n // cols)))
    for i, f in enumerate(fr): im.paste(f, (i % cols * w, i // cols * h))
    save_png(im, f"{OUT}/fx/{name}.png", colors)
    dump({"cell": [w, h], "cols": cols, "n": n, "fps": fps}, f"{OUT}/fx/{name}.json")


def cc(im, k, s):  # centre crop to k px, resize to s
    w, h = im.size; return im.crop(((w - k) // 2, (h - k) // 2, (w + k) // 2, (h + k) // 2)).resize((s, s), Image.LANCZOS)


def heat(t):
    """Black-body-like ramp, t 0..1 -> RGB."""
    p = [0, .25, .5, .75, 1]; c = [(34, 30, 30), (110, 34, 14), (222, 96, 22), (252, 190, 70), (255, 246, 210)]
    return np.stack([np.interp(t, p, [q[i] for q in c]) for i in range(3)], -1)


def fx():
    E = HAND + "/effects/"
    # fire: a loop of licking tongues drawn with a scrolling noise field and a heat ramp
    W, H, n = 64, 88, 16; big = noise(H * 2, W * 2, 26, 3, 3, True)[:, ::2]; yy = np.arange(H)[:, None] / H; xx = (np.arange(W)[None] + .5) / W * 2 - 1; out = []
    warp = noise(H * 2, W, 40, 4, 2, True)
    for i in range(n):
        sc = i * (H * 2) // n; nz = np.roll(big, -sc, 0)[:H]; wp = np.roll(warp, -sc, 0)[:H]
        x = xx + (wp - .5) * 1.5 * (1 - yy) ** .8; up = 1 - yy
        body = 1 - np.abs(x) / np.maximum(.10, .62 * (1 - up ** 1.5) + .05) - np.clip(.16 - up, 0, 1) * (1.2 + 9 * np.abs(xx))
        v = body * .75 + (nz - .5) * 2.0 * (.35 + up) - up * .62 + .28
        al = smooth(v, .0, .30) * smooth(yy, .0, .12) * smooth(1 - yy, 0, .09) * smooth(1 - np.abs(xx), 0, .2); c = heat(np.clip(.30 + v * .85, 0, 1))
        out.append(Image.fromarray(np.dstack([c, al * 240]).clip(0, 255).astype(np.uint8), "RGBA"))
    sheet("fire", out, 8, 16)
    puffs = [np.asarray(cc(f, 216, 128), np.float32) for f in frames_of(E + "smoke/oga_smoke_puffs_sheet.png")["smoke_puff"]]
    sheet("smoke", [tint_puff(p, (74, 72, 74), 1.1) for p in puffs], 5, 12)
    sheet("dust", [tint_puff(np.asarray(Image.fromarray(p.astype(np.uint8), "RGBA").resize((96, 96), Image.LANCZOS), np.float32), (172, 163, 152), 1.7) for p in puffs[::2] + puffs[-1:]], 6, 14)
    # explosion: smoke puffs burning through a heat ramp, with flying sparks
    S = 176; rng = np.random.default_rng(5); out = []; N = 24
    bl = [(rng.normal(0, 21), rng.normal(4, 13), rng.uniform(.55, 1.05), rng.uniform(0, 5), rng.integers(4)) for _ in range(11)]
    sp = [(rng.uniform(0, 6.28), rng.uniform(40, 95), rng.uniform(.8, 2.2)) for _ in range(46)]
    for i in range(N):
        t = i / (N - 1); rgb = np.zeros((S, S, 3), np.float32); al = np.zeros((S, S), np.float32)
        for x, y, s, dl, ro in bl:
            j = np.clip((i - dl * .5) / N, 0, 1)
            p = puffs[int(min(13, 2 + j * 14))]; g = s * (.45 + .75 * j ** .5)
            q = Image.fromarray(p.astype(np.uint8), "RGBA").rotate(90 * int(ro) + j * 25, Image.BICUBIC).resize((max(2, int(128 * g)),) * 2, Image.LANCZOS)
            q = np.asarray(q, np.float32); m = np.zeros((S, S)); W = q.shape[0]
            px = int(S / 2 + x * (.4 + j) - W / 2); py = int(S / 2 + 10 + y * (.4 + j) - j * 30 - W / 2)
            y0, x0 = max(0, py), max(0, px); y1, x1 = min(S, py + W), min(S, px + W)
            sub = q[y0 - py:y1 - py, x0 - px:x1 - px]; m[y0:y1, x0:x1] = np.clip(sub[..., 3] / 255 * 2.1, 0, 1) * min(1, (1 - j) * 2.1)
            core = np.zeros((S, S)); core[y0:y1, x0:x1] = sub[..., 3] / 255
            h = np.clip((1.18 - j * 2.0) * (.55 + core * .75) + (noise(S, S, 12, int(dl * 99)) - .5) * .7, 0, 1)
            rgb = rgb * (1 - m[..., None]) + heat(h) * m[..., None]; al = m + al * (1 - m)
        im = Image.fromarray(np.dstack([rgb / np.maximum(al, 1e-3)[..., None], al * 255]).clip(0, 255).astype(np.uint8), "RGBA")
        d = ImageDraw.Draw(im)
        if i < 15:
            for a, r, z in sp:
                k = 1 - (1 - (i + 1) / 15) ** 2; qx = S / 2 + np.cos(a) * r * k * .9; qy = S / 2 + 8 + np.sin(a) * r * k * .75 - 26 * np.sin(k * 3.1)
                d.ellipse((qx - z, qy - z, qx + z, qy + z), fill=tuple(int(v) for v in heat(1 - i / 17)) + (int(255 * (1 - i / 15)),))
        out.append(im)
    sheet("explosion", out, 6, 20)
    # firework in white so the game can tint it
    out = []
    for f in frames_of(E + "fireworks/oga_firework_yellow_sheet.png")["firework_burst"]:
        a = np.asarray(cc(f, 252, 176), np.float32); v = a[..., :3].max(2)
        g = np.clip(a[..., 3] * 1.25, 0, 255)
        g = np.maximum(g, blur(g, 2.2) * .8); core = 170 + 85 * np.clip(v / 255 * a[..., 3] / 200, 0, 1)
        out.append(Image.fromarray(np.dstack([core, core, core, g]).clip(0, 255).astype(np.uint8), "RGBA"))
    sheet("firework", out, 6, 22, 256)
    # debris: Reiner's exploding stone, enlarged and mixed twice for more chunks
    ex = frames_of(E + "debris/reiner_stone_explodes.png")["stone_explodes"]; out = []
    for i, f in enumerate(ex):
        c = Image.new("RGBA", (112, 112)); k = i / 16
        for r, s, dx, dy in ((0, 1.7, 0, 0), (90, 1.3, 6, 6), (200, 1.1, -8, 2)):
            g = f.rotate(r).resize((int(64 * s),) * 2, Image.LANCZOS)
            c.alpha_composite(g, (int(56 - g.width / 2 + dx), int(max(0, 56 - g.height / 2 + dy - 18 * np.sin(k * 3.1) * (s - .9)))))
        a = np.asarray(c, np.float32).copy(); a[..., :3] = grade(a[..., :3], .5, (1.12, 1.08, 1.05)); a[..., 3] *= 1 - max(0, k - .7) * 2.4
        out.append(Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA"))
    sheet("debris", out, 6, 20, 256)
    # magic: healing light, a soft glow with rising sparks
    rng = np.random.default_rng(12); out = []; M = 96; Y, X = np.mgrid[0:M, 0:M].astype(np.float32)
    sp = [(rng.uniform(0, 6.28), rng.uniform(8, 30), rng.uniform(0, .45), rng.uniform(30, 58), rng.uniform(1.0, 2.1)) for _ in range(26)]
    for i in range(20):
        t = i / 19; g = np.exp(-(((X - 48) / 25) ** 2 + ((Y - 74) / 11) ** 2)) * np.sin(np.pi * min(1, t * 1.15)) * .55; hot = np.zeros((M, M), np.float32)
        for a, r, dl, up, z in sp:
            k = (t - dl) / .55
            if not 0 < k < 1: continue
            x = 48 + np.cos(a) * r * (1 - .3 * k); y = 76 + np.sin(a) * r * .36 - up * k; e = np.sin(np.pi * k)
            dx, dy = np.abs(X - x), np.abs(Y - y)
            hot = np.maximum(hot, e * np.maximum(np.exp(-(dx * dx + dy * dy) / (z * z)), .75 * np.exp(-dx / z * 1.6 - dy * 1.5) + .75 * np.exp(-dy / z * 1.2 - dx * 1.5) - .1))
        hot = np.clip(hot, 0, 1); al = np.clip(g + hot, 0, 1); q = (hot / np.maximum(al, .01))[..., None]
        out.append(Image.fromarray(np.dstack([np.array([170, 220, 140]) * (1 - q) + np.array([255, 248, 205]) * q, al * 245]).clip(0, 255).astype(np.uint8), "RGBA"))
    sheet("magic", out, 5, 18)


def tint_puff(p, rgb, k):
    l = lum(p[..., :3]); m = p[..., 3] > 20; l = l / max(1, l[m].mean()) if m.any() else l * 0 + 1
    n = .86 + .28 * noise(*l.shape, 14, 3)
    return Image.fromarray(np.dstack([np.clip(np.array(rgb) * (l * n)[..., None], 0, 255), np.clip(p[..., 3] * k, 0, 255)]).astype(np.uint8), "RGBA")


# ------------------------------------------------------------------ TERRAIN
N = 512


def bomb(patches, n, seed, base=None, soft=.75):
    """Seamless texture by scattering soft-edged photo patches on a torus."""
    rng = np.random.default_rng(seed); out = np.zeros((N, N, 3), np.float32)
    out[:] = np.mean([p.reshape(-1, 3).mean(0) for p in patches], 0)
    for _ in range(n):
        p = patches[rng.integers(len(patches))]; p = np.rot90(p, rng.integers(4)) if soft else p
        if rng.random() < .5: p = p[:, ::-1]
        h, w = p.shape[:2]; yy = np.linspace(-1, 1, h)[:, None]; xx = np.linspace(-1, 1, w)[None]
        m = smooth(1 - np.sqrt(xx ** 2 + yy ** 2) + (noise(h, w, 9, int(rng.integers(1e6)), 2) - .5) * .5, .02, .35)[..., None]
        iy = (np.arange(h) + rng.integers(N)) % N; ix = (np.arange(w) + rng.integers(N)) % N
        g = np.ix_(iy, ix); out[g] = out[g] * (1 - m) + p * m
    return out


def wblur(a, r):
    q = int(r * 3) + 2
    return blur(np.pad(a, q, mode="wrap"), r)[q:-q, q:-q]


def light(h, k):
    """Directional light (upper left) on a periodic height map."""
    return ((np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .8 + (np.roll(h, -1, 0) - np.roll(h, 1, 0))) * k


def flat(p, r=12):
    """Remove the low-frequency light of a patch so tiles do not show blotches."""
    return np.stack([p[..., i] - blur(p[..., i], r) + p[..., i].mean() for i in range(3)], -1)


def tile_save(a, name):
    im = Image.fromarray(a.clip(0, 255).round().astype(np.uint8), "RGB"); save_png(im, f"{OUT}/terrain/{name}.png")


def scatter(a, n, seed, col, size, alpha):
    """Tiny soft specks (twigs, frozen grass, pebbles)."""
    rng = np.random.default_rng(seed)
    for _ in range(n):
        x, y = rng.integers(N, size=2); L = rng.uniform(*size); th = rng.uniform(-.7, .7); c = np.array(col[rng.integers(len(col))]); al = rng.uniform(*alpha)
        for t in np.arange(0, L, .5):
            px, py = x + t * np.cos(th), y + t * np.sin(th); i, j = int(px) % N, int(py) % N
            a[j, i] = a[j, i] * (1 - al) + c * al
    return a


def snow_tex(seed=11):
    big = noise(N, N, 170, seed, 3, True); mid = noise(N, N, 46, seed + 1, 4, True); fine = noise(N, N, 3, seed + 2, 2, True)
    rid = 1 - np.abs(noise(N, N, 74, seed + 3, 3, True) * 2 - 1)                      # wind-blown crests
    hgt = wblur(mid * 14 + rid * 9 + big * 16, 1.6)
    L = light(hgt, 13) + light(noise(N, N, 12, seed + 4, 3, True), 16)
    t = (big - .5) * 22 + np.clip(L, -20, 14) + (fine - .5) * 14
    a = np.array([206, 213, 222], np.float32) + t[..., None] * np.array([1.05, 1.0, .88])
    rng = np.random.default_rng(seed); sp = rng.random((N, N)); a[sp > .9975] += 16                 # glints
    return a


def terrain():
    a = snow_tex()
    g = smooth(noise(N, N, 60, 77, 3, True), .60, .74)                                              # frozen tufts gathered in spots
    a = scatter(a, 330, 3, [(120, 122, 126), (128, 116, 100), (96, 106, 122)], (1, 4), (.12, .42))
    tuft = scatter(a.copy(), 1500, 4, [(126, 114, 92), (108, 104, 96)], (1, 5), (.2, .5)); a = a + (tuft - a) * g[..., None]
    tile_save(a, "snow")
    # dirt: Reiner's earth, greyed, trampled, with snow left in the hollows
    e = np.asarray(Image.open(src("T_groundpack_3_iso/earthy tileset.bmp")).convert("RGB"), np.float32)
    ps = [flat(e[436:476, 450:508], 9)]
    d = bomb(ps, 1500, 5); d = grade(d, .42); d = d - d.mean((0, 1)) + np.array([122, 111, 101])
    h1 = noise(N, N, 40, 21, 4, True); h2 = noise(N, N, 11, 22, 3, True)
    d = d * (0.80 + .4 * h1)[..., None] + np.clip(light(wblur(h2 * 8 + h1 * 12, 1), 9), -26, 20)[..., None]
    m = smooth(noise(N, N, 34, 23, 4, True) + (noise(N, N, 5, 24, 2, True) - .5) * .35, .60, .74) * .85
    s = snow_tex(31) - 14; d = d * (1 - m[..., None]) + s * m[..., None]
    d = scatter(d, 500, 6, [(86, 78, 72), (158, 150, 144), (206, 210, 216)], (1, 3), (.25, .7)); tile_save(d, "dirt")
    # rock: grey slabs from Reiner's boulders with snow in the cracks
    r = np.asarray(Image.open(src("T_rocks_iso/rocks*")).convert("RGB"), np.float32)
    ps = [flat(r[y0:y1, x0:x1], 16) for x0, y0, x1, y1 in [(85, 545, 145, 595), (285, 540, 345, 590)]]
    k = bomb(ps, 900, 8); k = grade(k, .55, (.92, .90, .92)); k = k - k.mean((0, 1)) + np.array([112, 116, 124])
    vh, ve = voronoi(46, 9); hh = vh * 26 + noise(N, N, 34, 41, 4, True) * 34
    k = k + np.clip(light(wblur(hh, .8), 5), -34, 30)[..., None]; k *= (1 - .45 * (1 - smooth(ve, 0, 5)))[..., None]
    m = smooth(noise(N, N, 38, 43, 4, True) * .75 + .32 * (1 - smooth(ve, 2, 12)) + (noise(N, N, 6, 44, 2, True) - .5) * .22, .56, .72) * .92
    k = k * (1 - m[..., None]) + (snow_tex(51) - 8) * m[..., None]; tile_save(k, "rock")
    # ice: frozen river
    b1, b2 = noise(N, N, 130, 61, 4, True), noise(N, N, 30, 62, 4, True)
    i = np.array([44, 74, 88], np.float32) + ((b1 - .5) * 62 + (b2 - .5) * 34)[..., None] * np.array([.75, 1.0, 1.06])
    i += np.clip(light(wblur(noise(N, N, 60, 63, 3, True) * 10, 2), 7), -7, 9)[..., None]
    for cells, sd, wd, st in ((13, 64, 1.5, .62), (60, 65, .9, .34)):
        _, ed = voronoi(cells, sd, warp=16); br = smooth(noise(N, N, 70, sd + 9, 3, True), .36, .62)
        ln = (1 - smooth(ed, .2, wd + .9)) * br * st; gl = (1 - smooth(ed, 0, 9)) * br * st * .3
        i = i * (1 - (ln + gl)[..., None]) + np.array([188, 210, 220]) * (ln + gl)[..., None]
    m = smooth(noise(N, N, 64, 66, 5, True) + (noise(N, N, 4, 67, 1, True) - .5) * .12, .54, .82) * .62
    i = i * (1 - m[..., None]) + np.array([188, 202, 214]) * m[..., None]
    i += (noise(N, N, 2, 68, 1, True) - .5)[..., None] * 7; tile_save(i, "ice")
    tile_save(field_tex(d), "field")


def voronoi(n, seed, warp=9):
    """Periodic Voronoi: (cell height, distance to edge)."""
    rng = np.random.default_rng(seed); p = rng.random((n, 2)) * N; v = rng.random(n)
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    xx = xx + (noise(N, N, 40, seed + 1, 3, True) - .5) * warp * 3; yy = yy + (noise(N, N, 40, seed + 2, 3, True) - .5) * warp * 3
    d1 = np.full((N, N), 1e9, np.float32); d2 = d1.copy(); id_ = np.zeros((N, N), int)
    for i, (x, y) in enumerate(p):
        dx = np.abs(xx - x) % N; dy = np.abs(yy - y) % N; d = np.hypot(np.minimum(dx, N - dx), np.minimum(dy, N - dy))
        c = d < d1; d2 = np.where(c, d1, np.minimum(d2, d)); d1 = np.where(c, d, d1); id_[c] = i
    return v[id_] + noise(N, N, 60, seed + 3, 2, True), d2 - d1


def field_tex(dirt):
    """Static winter wheat: furrows with snow, and rows of Reiner's ripe grain faded to frozen straw."""
    yy = np.arange(N)[:, None]; ROW = 32; ph = (yy + (noise(N, N, 60, 71, 2, True) - .5) * 9) / ROW * 2 * np.pi
    f = np.sin(ph); a = dirt * .9 + (np.cos(ph) * 13)[..., None]
    m = smooth(-f * .5 + noise(N, N, 14, 72, 3, True) * 1.15, .40, .75) * .92
    a = a * (1 - m[..., None]) + (snow_tex(73) - 8) * m[..., None]
    rng = np.random.default_rng(9); tufts = []
    for fn, k in (("0011", .40), ("0011", .46), ("0010", .42)):
        t = key(src(f"T_growing_grain/growing grain {fn}.bmp")).trim(); t.c = grade(t.c, .30, (1.02, .95, .88)); t = t.scale(k); tufts += [t, t.flip()]
    for r in range(N // ROW):
        for x in range(0, N, 13):
            if noise_at(x, r, 5) < .30: continue
            t = tufts[rng.integers(len(tufts))]; w, h = t.size; y0 = int(r * ROW + ROW * .25 + rng.integers(-3, 4) - h + 6); x0 = x + int(rng.integers(-4, 5))
            iy = (np.arange(h) + y0) % N; ix = (np.arange(w) + x0) % N; g = np.ix_(iy, ix)
            a[g] *= (1 - t.s * .5)[..., None]; A = (t.a * .95)[..., None]
            fr = smooth(noise(h, w, 6, int(rng.integers(1e6)), 1), .5, .72)[..., None] * .7
            a[g] = a[g] * (1 - A) + (t.c * (1 - fr) + SNOW * .96 * fr) * A
    return a


def noise_at(x, y, s): return np.random.default_rng((x * 73856093) ^ (y * 19349663) ^ s).random()


# ------------------------------------------------------------------ PROPS
TOWN = "T_beautiful_town_iso/beautiful town iso tileset.bmp"
BLUE, RED = (62, 88, 132), (134, 34, 30)


def cut(pat, box, m=2):
    return key(src(pat), (max(0, box[0] - m), max(0, box[1] - m), box[2] + m + 16, box[3] + m + 4))


def biggest(s):
    """Keep only the connected blob that is largest (drops slivers of neighbours in a tight crop)."""
    m = s.a > .1; best = None
    while m.any():
        y, x = np.argwhere(m)[0]; r = np.zeros_like(m); r[y, x] = True
        while True:
            n = dil(dil(r)) & (s.a > .1)
            if (n == r).all(): break
            r = n
        if best is None or r.sum() > best.sum(): best = r
        m &= ~r
    s.a = s.a * best; near = blur(best.astype(np.float32), 9) > .004; s.s = s.s * near
    return s.trim()


def prop(n):
    B = {"crate": (657, 204, 729, 282), "crate_open": (741, 207, 826, 285), "cart": (711, 297, 795, 381), "hay": (324, 393, 378, 441), "hay_b": (321, 453, 378, 510), "sack": (289, 96, 318, 153)}
    if n in B:
        s = biggest(cut(TOWN, B[n], 1)); s.c = grade(s.c, .62, (.98, .95, .92)); return s
    if n.startswith("logs"):
        s = key(src(f"T_woodwag_empt/**/wood for woodwaggon000{n[-1]}.bmp")).trim(); s.c = grade(s.c, .50, (.80, .74, .70)); return cast(s, .05, .3)
    if n.startswith("wagon"):
        s = key(src(f"T_covered_wagon/covered*/stopped empty000{n[-1]}.bmp")).trim(); s.c = grade(s.c, .60, (.95, .93, .92)); return s
    if n.startswith("heap"):
        s = key(src(f"T_stoneheap/**/stone heap000{n[-1]}.bmp"), bg=(97, 68, 43)).trim(); s.c = grade(s.c, .5, (.84, .83, .84)); return s
    raise KeyError(n)


def draw4(w, h, fn):
    """Vector drawing at 4x, reduced with Lanczos."""
    im = Image.new("RGBA", (w * 4, h * 4)); fn(ImageDraw.Draw(im), im); a = np.asarray(im.resize((w, h), Image.LANCZOS), np.float32)
    return Spr(a[..., :3], a[..., 3] / 255)


def beam(im, p0, p1, wd, col, seed=0):
    """Timber: polygon with wood grain along its length, lit from the upper left (4x space)."""
    (x0, y0), (x1, y1) = p0, p1; L = int(np.hypot(x1 - x0, y1 - y0)) + 1
    g = noise(wd, 64, 5, seed, 3); g = np.repeat(g, -(-L // 64), 1) if L > 64 else g
    g = np.asarray(Image.fromarray((g * 255).astype(np.uint8)).resize((L, wd), Image.BILINEAR), np.float32) / 255
    v = np.linspace(1.22, .62, wd)[:, None] * (.72 + g * .56); v[:, :3] *= .7; v[:, -3:] *= .7
    t = Image.fromarray(np.dstack([np.clip(np.array(col) * v[..., None], 0, 255), np.full((wd, L), 255.)]).astype(np.uint8), "RGBA")
    ang = -np.degrees(np.arctan2(y1 - y0, x1 - x0)); r = t.rotate(ang, Image.BICUBIC, expand=True)
    im.alpha_composite(r, (max(0, int((x0 + x1) / 2 - r.width / 2)), max(0, int((y0 + y1) / 2 - r.height / 2))))


def banner(col, h=78, cloth=(30, 22), team=0, seed=1):
    """Flag on a pole: waving cloth with folds, muted team colour, simple emblem."""
    cw, ch = cloth; W = cw + 14

    def fn(d, im):
        beam(im, (6 * 4, 4 * 4), (6 * 4, h * 4 - 2), 10, (112, 86, 62), seed)
        d.ellipse((3.6 * 4, 1 * 4, 8.4 * 4, 5.8 * 4), fill=(150, 126, 84, 255))
        n = cw * 4; dents = noise(1, n, 40, seed, 2)[0]
        for i in range(n):
            u = i / n; dy = np.sin(u * 6.2 + seed) * 9 * u + u * 14; fold = 1 + .26 * np.cos(u * 6.2 + seed + .5) - .12 * u
            bot = ch * 4 - (abs(u - 1) < .42) * (18 - abs(u * 2 - 1.58) * 40) * 0 - (dents[i] - .5) * 16
            for y in range(int(bot)):
                v = y / (ch * 4); c = np.array(col, float) * fold * (1.10 - .28 * v)
                if team == 0:                       # pale diamond and hem
                    q = abs(u - .46) / .20 + abs(v - .48) / .34
                    if .62 < q < 1 or q < .28 or v > .93 or v < .05: c = np.array((196, 192, 176)) * fold * (1.02 - .2 * v)
                else:                               # crude black claw marks
                    if .22 < v < .80 and min(abs((u - .30) - (v - .5) * .22), abs((u - .50) - (v - .5) * .22), abs((u - .70) - (v - .5) * .22)) < .045: c = np.array((34, 26, 26)) * fold
                im.putpixel((6 * 4 + 4 + i, int(9 * 4 + y + dy)), tuple(int(min(255, k)) for k in c) + (255,))
    s = draw4(W, h, fn); s.c += (noise(h, W, 3, seed, 1) - .5)[..., None] * 16
    return cast(s, .12, .86, .3) if h > 60 else s


def drape(col, w, h, team, seed=2):
    """Long cloth hung on a wall."""
    def fn(d, im):
        for x in range(w * 4):
            u = x / (w * 4); fold = 1 + .16 * np.sin(u * 14 + seed); bot = h * 4 - (6 * abs(np.sin(u * 9.4)) if team else abs(u - .5) * 26)
            for y in range(4, int(bot)):
                v = y / (h * 4); c = np.array(col, float) * fold * (1.1 - .3 * v)
                q = abs(u - .5) / .36 + abs(v - .42) / .20
                if team == 0 and (.55 < q < 1 or q < .25 or abs(u - .5) > .44): c = np.array((190, 186, 170)) * fold
                if team == 1 and .2 < v < .7 and min(abs(u - .28), abs(u - .5), abs(u - .72)) < .06: c = np.array((32, 24, 24)) * fold
                im.putpixel((x, y), tuple(int(min(255, k)) for k in c) + (255,))
        d.rectangle((0, 0, w * 4, 7), fill=(84, 64, 48, 255))
    s = draw4(w, h, fn); sh = np.zeros_like(s.a); sh[1:, 1:] = s.a[:-1, :-1]; s.s = blur(sh, 1) * .4
    return s


def target():
    def fn(d, im):
        beam(im, (10 * 4, 14 * 4), (3 * 4, 45 * 4), 10, (108, 82, 58), 1); beam(im, (22 * 4, 14 * 4), (29 * 4, 45 * 4), 10, (108, 82, 58), 2)
        for r, c in ((14, (120, 98, 62)), (13, (196, 178, 132)), (10, (120, 48, 40)), (7.2, (206, 196, 170)), (4.4, (120, 48, 40)), (1.9, (214, 190, 110))):
            d.ellipse(((16 - r) * 4, (16 - r) * 4, (16 + r) * 4, (16 + r) * 4), fill=c + (255,))
        for x, y in ((17, 13), (12, 19), (19, 20)): d.line((x * 4, y * 4, (x + 5) * 4, (y - 4) * 4), fill=(60, 46, 34, 255), width=4); d.line(((x + 4) * 4, (y - 3.2) * 4, (x + 6) * 4, (y - 4.8) * 4), fill=(220, 220, 214, 255), width=8)
    s = draw4(34, 47, fn); s.c += (noise(47, 34, 3, 4, 2) - .5)[..., None] * 34
    return cast(snow(s, None, seed=5, ledge=2, ledge_amt=.7), .2, .5)


# ------------------------------------------------------------------ BUILDINGS
class Bld:
    """A building sprite plus props; keeps coordinates of the first sprite while the canvas grows."""
    def __init__(self, s, wall=None):
        self.s = s; self.ox = self.oy = 0; b = s.bbox(); self.b = b; self.cx = (b[0] + b[2]) / 2 if wall is None else sum(wall) / 2; self.y = b[3]

    def put(self, p, x, y, behind=False):
        """Place p with its bottom centre at x,y."""
        bx = p.bbox(); X = x - (bx[0] + bx[2]) / 2 + self.ox; Y = y - bx[3] + self.oy
        if behind:
            l, t = max(0, int(round(-X))), max(0, int(round(-Y))); w, h = self.s.size
            r, b = max(0, int(X) + p.size[0] - w + 1), max(0, int(Y) + p.size[1] - h + 1)
            base = Spr(np.zeros((h + t + b, w + l + r, 3)), np.zeros((h + t + b, w + l + r))); base, _, _ = base.over(p, X + l, Y + t)
            self.s, _, _ = base.over(self.s, l, t); self.ox += l; self.oy += t
        else:
            self.s, l, t = self.s.over(p, X, Y); self.ox += l; self.oy += t
        return self

    def done(self, fh, dx=0):
        s = self.s; x0, y0, x1, y1 = s.bbox(True); x0, y0 = max(0, x0 - 1), max(0, y0 - 1); s = s.crop((x0, y0, min(s.size[0], x1 + 1), min(s.size[1], y1 + 1)))
        return s, (int(round(self.cx + dx + self.ox - x0)), int(round(self.y + self.oy - y0 - fh / 2)))


def house_of(pat, box, roofs, holes=(), width=None, roof_rgb=None, wall=(1, 1, 1), sat=.72, amt=.55, seed=1, bg_shadow=True, roof_gam=1.0, dark=1.0, roofmask=None, cell=26, mix=.92):
    """Cut a building, mute it, recolour the roof, scale to `width` px of solid body, then lay snow."""
    s = key(src(pat), box, shadow=False if 'mainbuilding' in pat else None); m = polymask(s.size, roofs) if roofmask is None else roofmask(s.c)
    if holes: m = m * (1 - polymask(s.size, holes))
    if 'mainbuilding' in pat:                                                 # close pinholes left between the wings
        out = np.zeros(np.array(s.a.shape) + 2, bool); out[0] = out[-1] = True; out[:, 0] = out[:, -1] = True; em = np.pad(s.a < .5, 1, constant_values=True)
        while True:
            nx = dil(out) & em
            if (nx == out).all(): break
            out = nx
        hole = (s.a < .99) & ~dil(out)[1:-1, 1:-1]; s.c[hole & (s.a < .5)] = (46, 46, 52); s.a[hole] = 1
    s.c = grade(s.c, sat, tuple(dark * k for k in wall))
    if roof_rgb: s.c = recolor(s.c, m, roof_rgb, roof_gam, mix)
    b = s.bbox(); k = width / (b[2] - b[0]) if width else 1.0
    if k != 1:
        m = np.asarray(Image.fromarray(m.astype(np.float32)).resize((round(s.size[0] * k), round(s.size[1] * k)), Image.BILINEAR)); s = s.scale(k)
    if s.s.max() < .1: s = cast(s); m = np.pad(m, ((0, s.a.shape[0] - m.shape[0]), (0, s.a.shape[1] - m.shape[1])))
    return snow(s, m, amt, seed, cell)


R_HOUSE = ([[(84, 2), (6, 68), (9, 181), (84, 115), (162, 178), (163, 66)]], [[(60, 43), (76, 43), (76, 82), (60, 74)]])
R_SAW = ([[(72, 19), (6, 44), (6, 172), (72, 141), (138, 172), (138, 121), (185, 140), (185, 62)]], ())
R_BARR = ([[(68, 13), (10, 41), (10, 141), (68, 118), (127, 141), (127, 41)], [(127, 99), (198, 99), (198, 185), (122, 185), (127, 141)]], [[(81, 51), (98, 51), (98, 80), (81, 80)]])
R_LODGE = ([[(111, 14), (13, 55), (13, 158), (109, 121), (212, 160), (212, 55)]], [[(86, 0), (136, 0), (136, 45), (86, 45)]])
R_SMITH = ([[(41, 17), (100, 30), (168, 12), (168, 132), (10, 132), (10, 86), (41, 69)]], ())
R_STONE = ([[(76, 34), (143, 34), (191, 55), (197, 78), (196, 187), (108, 161), (21, 187), (21, 60), (53, 43)]], [[(87, 0), (130, 0), (130, 49), (87, 49)]])
R_STABLE = ([[(9, 15), (176, 15), (176, 87), (9, 87)]], ())
R_HUT = ([[(9, 23), (144, 23), (144, 114), (9, 114)]], [[(24, 10), (50, 10), (50, 45), (24, 45)]])
R_FARM = ([[(63, 29), (195, 29), (194, 168), (63, 168)], [(14, 65), (63, 48), (63, 128), (14, 144)]], [[(80, 0), (125, 0), (125, 42), (80, 42)]])
R_MINE = ([[(106, 13), (181, 66), (176, 82), (110, 121), (53, 79), (47, 56)]], ())
SLATE = (84, 98, 118)
BLOOD = (86, 44, 38)


def teal(c):
    m = ((c[..., 1] > c[..., 0] + 26) & (c[..., 2] > c[..., 0] + 26) & (np.abs(c[..., 1] - c[..., 2]) < 40)).astype(np.float32)
    return smooth(blur(m, .7), .15, .55)


def orange(c):
    m = ((c[..., 0] > c[..., 1] * 1.28) & (c[..., 1] > c[..., 2] * 1.12) & (c[..., 0] > 90)).astype(np.float32); m[250:] = 0
    m = blur(m, 1.2); return smooth(m, .35, .75)


def hall(team):
    pat = "T_castle_mainbuilding/*green*" if team == 0 else "T_castle_mainbuilding/*red roof*"
    s = house_of(pat, (0, 14, 192, 374), (), roofmask=teal if team == 0 else orange, width=250, roof_rgb=SLATE if team == 0 else BLOOD, sat=.45 if team == 0 else .5,
                 wall=(.96, .95, .95) if team == 0 else (.80, .72, .70), amt=.56, seed=21 + team, cell=36, roof_gam=1.0)
    b = Bld(s); y = b.y; col = BLUE if team == 0 else RED
    b.put(drape(col, 17, 62, team), 46, y - 66).put(drape(col, 17, 62, team, 3), 168 - 34, y - 66)
    b.put(banner(col, 74, (32, 22), team, 4), 70, b.b[1] + 22, True)
    if team == 1:
        b.put(spikes(5), 26, y + 8).put(spikes(4, 7), 214, y + 10)
    else:
        b.put(snowy(prop("crate").scale(.52), 3), 208, y - 4).put(snowy(prop("sack").scale(.6), 4), 182, y - 1)
    return b.done(130)


def snowy(s, seed=1, amt=.7, ledge=3): return snow(s, None, seed=seed, ledge=ledge, ledge_amt=amt)


def spikes(n, seed=3):
    """Row of sharpened, tarred orc stakes."""
    rng = np.random.default_rng(seed); w = n * 11 + 10

    def fn(d, im):
        for i in range(n):
            x = 8 + i * 11 + rng.uniform(-2, 2); h = rng.uniform(26, 38); lean = rng.uniform(-5, 5)
            beam(im, (x * 4, 46 * 4), ((x + lean) * 4, (46 - h) * 4), 20, (92, 72, 58), i + seed)
            tx, ty = (x + lean) * 4, (46 - h) * 4; d.polygon([(tx - 10, ty + 6), (tx + 10, ty + 6), (tx + lean, ty - 26)], fill=(150, 122, 92, 255))
        beam(im, (2 * 4, 34 * 4), ((w - 3) * 4, 32 * 4), 12, (70, 56, 48), 9)
    return cast(snowy(draw4(w, 48, fn), seed, .5, 2), .12, .6)


def tower(team):
    im = Image.open(HAND + "/walls_gates_towers/reiner_ready/wall_tower_with_wall_right.png").convert("RGBA"); a = np.asarray(im, np.float32)[:, :132]
    roof = polymask((132, 247), [[(64, -2), (31, 32)] + [(64 + 62 * np.cos(t), 70 + 47 * np.sin(t)) for t in np.linspace(3.75, -.61, 44)] + [(97, 32)]])
    body = polymask((132, 247), [[(12, 95), (14, 108), (23, 124), (28, 134), (28, 226), (32, 236), (44, 243), (64, 247), (84, 243), (95, 236), (100, 226), (100, 134), (105, 124), (112, 108), (115, 95)]])
    al = np.maximum(roof, body) * a[..., 3] / 255; s = Spr(a[..., :3], al)
    cone = ((a[..., 0] > a[..., 2] * 1.25) & (roof > 0)).astype(np.float32); cone = smooth(blur(cone, 1), .3, .7) * roof
    s.c = grade(s.c, .5, (1, .98, .96) if team == 0 else (.74, .68, .66)); s.c = recolor(s.c, cone, SLATE if team == 0 else (112, 40, 34))
    k = .70; cone = np.asarray(Image.fromarray(cone).resize((round(132 * k), round(247 * k)), Image.BILINEAR)); s = s.scale(k)
    s = cast(s, .24, .45); cone = np.pad(cone, ((0, s.a.shape[0] - cone.shape[0]), (0, s.a.shape[1] - cone.shape[1])))
    s = snow(s, cone, .52, 31 + team, 18); b = Bld(s, (28 * k, 100 * k)); b.put(drape(BLUE if team == 0 else RED, 13, 40, team), 64 * k, b.y - 14)
    b.put(banner(BLUE if team == 0 else RED, 34, (20, 13), team, 5), 64 * k + 8, 8, True)
    return b.done(46)


PLOT = (104, 78)


def plot(seed, w=PLOT[0], h=PLOT[1]):
    f = np.asarray(Image.open(f"{OUT}/terrain/field.png").convert("RGB"), np.float32); y0 = 22
    f = np.asarray(Image.fromarray(f[y0:y0 + int(h / .62), 40:40 + int(w / .62)].astype(np.uint8)).resize((w, h), Image.LANCZOS), np.float32)
    yy = np.minimum(np.arange(h), np.arange(h)[::-1])[:, None] ; xx = np.minimum(np.arange(w), np.arange(w)[::-1])[None]
    e = np.minimum(yy, xx) + (noise(h, w, 9, seed, 3) - .5) * 13; return Spr(f, smooth(e, 1, 6))


def farm(orc=False):
    k = .54 if not orc else .80
    s = house_of("T_farmhouse/*", (610, 326, 830, 568), *R_FARM, width=183 * k, sat=.55 if not orc else .4, dark=1 if not orc else .66, amt=.58, seed=41 + orc, cell=20)
    b = Bld(s)
    if orc:
        b.cx = 80; b.put(banner(RED, 84, (30, 22), 1, 6), 146, b.y + 6).put(spikes(4, 5), 28, b.y + 10).put(snowy(prop("hay").scale(.7), 6), 118, b.y + 8); return b.done(86, 0)
    y = b.y; p = plot(3); b.put(p, b.b[2] + PLOT[0] / 2 - 6, y + 6, True)
    fe = Image.open(src("T_woodenfence_iso/*")).convert("RGB")
    fence = biggest(key(src("T_woodenfence_iso/*"), (0, 8, 66, 46))); fence.c = grade(fence.c, .35, (1.05, 1.05, 1.1)); fence = snowy(fence.scale(.58), 2, .7, 2)
    fw = fence.bbox()[2] - fence.bbox()[0]; x = b.b[2] + fw / 2 - 4
    while x + fw / 2 < b.b[2] + PLOT[0] + 2: b.put(fence, x, y + 10); x += fw - 1
    b.put(snowy(prop("hay").scale(.52), 8), b.b[2] + 8, y + 1)
    b.cx = (b.b[0] + b.b[2] + PLOT[0] - 6) / 2
    return b.done(98)


def barracks():
    s = house_of("T_barracks/*light*", (22, 684, 244, 972), *R_BARR, width=162, roof_rgb=(92, 74, 66), sat=.5, wall=(.96, .95, .97), amt=.56, seed=51)
    b = Bld(s); y = b.y; b.put(banner(BLUE, 78, (32, 23), 0, 2), 150, y - 58, True); b.put(drape(BLUE, 13, 34, 0), 27, y - 28).put(drape(BLUE, 13, 34, 0), 84, y - 28)
    b.put(rack(), 122, y + 4); return b.done(84)


def rack():
    """Weapon rack: spears and round shields."""
    def fn(d, im):
        beam(im, (4 * 4, 24 * 4), (38 * 4, 24 * 4), 8, (104, 80, 58), 3); beam(im, (6 * 4, 18 * 4), (6 * 4, 38 * 4), 9, (104, 80, 58), 4); beam(im, (36 * 4, 18 * 4), (36 * 4, 38 * 4), 9, (104, 80, 58), 5)
        for i, x in enumerate((11, 17, 23, 29)):
            beam(im, (x * 4, 38 * 4), ((x + 2) * 4, 7 * 4), 5, (126, 98, 68), i); d.polygon([((x + 1) * 4, 8 * 4), ((x + 3.4) * 4, 8 * 4), ((x + 2.3) * 4, 1 * 4)], fill=(176, 186, 196, 255))
        for x, c in ((14, BLUE), (27, (120, 122, 126))):
            d.ellipse(((x - 5.5) * 4, 25 * 4, (x + 5.5) * 4, 36 * 4), fill=(70, 62, 56, 255)); d.ellipse(((x - 4.6) * 4, 25.9 * 4, (x + 4.6) * 4, 35.1 * 4), fill=c + (255,)); d.ellipse(((x - 1.4) * 4, 29 * 4, (x + 1.4) * 4, 32 * 4), fill=(190, 192, 190, 255))
    return cast(snowy(draw4(42, 40, fn), 3, .5, 2), .15, .6, .35)


def archery():
    s = house_of("T_foresters_lodge/*2*", (272, 270, 494, 484), *R_LODGE, width=122, roof_rgb=(86, 96, 76), sat=.45, wall=(.92, .90, .88), amt=.52, seed=61, cell=20)
    b = Bld(s); y = b.y; t = target(); b.put(t, 6, y + 8).put(t.scale(.86), 128, y - 6).put(banner(BLUE, 70, (28, 20), 0, 7), 108, y - 52, True)
    b.put(snowy(prop("hay_b").scale(.55), 2), 104, y + 6); return b.done(78, 0)


def siegeyard():
    s = house_of("T_stable/*2.bmp", (4, 6, 200, 210), *R_STABLE, width=158, roof_rgb=(120, 104, 92), sat=.5, dark=.92, amt=.52, seed=71)
    b = Bld(s); y = b.y
    j = frames_of(HAND + "/siege/reiner_spear_catapult.png")["idle_sw"][0]; a = np.asarray(j, np.float32); c = unit_shadow(a, None); c = c.trim().scale(.86); c.c = grade(c.c, .5, (.9, .88, .86))
    b.put(snowy(c, 5, .4, 2), 92, y - 6).put(snowy(prop("logs1").scale(.5), 6), 150, y + 6).put(banner(BLUE, 80, (32, 23), 0, 8), 14, y - 78, True)
    b.put(snowy(prop("heap8").scale(.55), 5), 24, y + 3).put(snowy(prop("heap8").scale(.45), 6), 38, y + 6); return b.done(84)


def smithy():
    s = house_of("T_smithy/*", (552, 10, 744, 216), *R_SMITH, width=134, roof_rgb=(128, 78, 60), sat=.5, wall=(.88, .87, .88), amt=.50, seed=81, cell=20)
    m = s.bbox(); w, h = s.size                                                       # forge glow at the door
    yy, xx = np.mgrid[0:h, 0:w]; g = np.exp(-(((xx - m[0] - 66) / 17) ** 2 + ((yy - m[3] + 17) / 15) ** 2)) * s.a; s.c = s.c * (1 - .5 * g[..., None]) + np.array([244, 142, 52]) * g[..., None] * .5
    b = Bld(s); y = b.y

    def anvil(d, im):
        d.rectangle((8 * 4, 14 * 4, 17 * 4, 23 * 4), fill=(92, 72, 56, 255)); d.polygon([(2 * 4, 6 * 4), (24 * 4, 6 * 4), (20 * 4, 10 * 4), (16 * 4, 11 * 4), (17 * 4, 15 * 4), (8 * 4, 15 * 4), (9 * 4, 11 * 4)], fill=(74, 80, 90, 255)); d.line((3 * 4, 6.5 * 4, 23 * 4, 6.5 * 4), fill=(150, 160, 170, 255), width=5)
    b.put(cast(draw4(26, 24, anvil), .2, .5), 112, y + 9).put(snowy(prop("crate").scale(.42), 2), 10, y + 6); return b.done(76)


def camp():
    s = house_of("T_stone_hut/*1.bmp", (276, 10, 512, 262), *R_STONE, width=158, roof_rgb=(134, 116, 90), sat=.5, wall=(.96, .95, .96), amt=.56, seed=91, cell=28)
    b = Bld(s); y = b.y; b.put(snowy(prop("wagon3").scale(.74), 3, .7), 172, y - 12, True); b.put(banner(BLUE, 112, (44, 30), 0, 3), -6, y + 2)
    b.put(snowy(prop("crate").scale(.55), 4), 158, y + 8).put(snowy(prop("sack").scale(.62), 5), 136, y + 9).put(drape(BLUE, 16, 40, 0), 48, y - 14).put(drape(BLUE, 16, 40, 0), 112, y - 14); return b.done(90)


def goldmine():
    s = house_of("T_mine/*1.bmp", (536, 10, 760, 220), *R_MINE, width=122, sat=.45, wall=(.94, .94, .97), amt=.56, seed=101, cell=20)
    b = Bld(s); y = b.y
    ore = prop("heap5").scale(.62); n = noise(ore.size[1], ore.size[0], 5, 4, 2); m = smooth(n, .55, .62); ore.c = ore.c * (1 - m[..., None] * .8) + np.array([214, 164, 62]) * m[..., None] * .8 * (lum(ore.c) / 120)[..., None]
    b.put(cast(ore, .1, .5, .3), 98, y + 2); o2 = ore.scale(.6); b.put(o2, 74, y + 6); return b.done(70)


def quarry():
    s = house_of("T_quarry/*", (24, 480, 192, 656), (), roofmask=lambda c: np.zeros(c.shape[:2], np.float32), width=126, sat=.42, wall=(.90, .90, .92), amt=.5, seed=111)
    s = snow(s, polymask(s.size, [[(0, 0), (s.size[0], 0), (s.size[0], 74), (0, 62)]]), .40, 112, 16, ledge=0, eave=False)
    b = Bld(s); y = b.y; b.put(snowy(prop("heap3").scale(.7), 7, .8), 116, y + 6).put(snowy(prop("heap8").scale(.6), 8, .8), 90, y + 9).put(snowy(prop("heap6").scale(.6), 9, .8), 6, y + 6); return b.done(74)


def lumberyard():
    s = house_of("T_sawmill/*", (224, 580, 446, 830), *R_SAW, width=124, sat=.62, wall=(1.0, .95, .90), amt=.50, seed=121, cell=20)
    b = Bld(s); y = b.y; b.put(snowy(prop("logs2").scale(.62), 3, .8), 104, y + 8).put(snowy(prop("logs1").scale(.55), 4, .8), 10, y + 9); return b.done(74)


def human_house(v=0):
    s = house_of("T_half_timbered_house/*1.bmp", (396, 590, 578, 860), *R_HOUSE, width=106, sat=.55, wall=(.95, .94, .94), roof_rgb=(80, 82, 90), amt=.54, seed=131 + v, cell=20)
    return Bld(s).done(64)


def orc_hut():
    s = house_of("T_simple_hut/*2.BMP", (20, 196, 190, 392), *R_HUT, width=98, sat=.42, dark=.66, roof_rgb=(72, 60, 52), amt=.50, seed=141, cell=18)
    b = Bld(s); y = b.y; b.put(banner(RED, 62, (24, 17), 1, 9), 90, y + 5).put(spikes(3, 11).scale(.8), 12, y + 8); return b.done(60)


def orc_barracks():
    s = house_of("T_barracks/*light*", (22, 684, 244, 972), *R_BARR, width=162, roof_rgb=(74, 52, 48), sat=.38, wall=(.80, .76, .76), amt=.30, seed=52)
    b = Bld(s); y = b.y; b.put(banner(RED, 78, (32, 23), 1, 2), 150, y - 58, True); b.put(drape(RED, 13, 34, 1), 27, y - 28).put(drape(RED, 13, 34, 1), 84, y - 28)
    b.put(rack(), 122, y + 4).put(spikes(4, 5), -6, y + 9).put(spikes(3, 8).scale(.9), 176, y + 9); return b.done(84)


def orc_mill():
    """Windmill of NEW AMSTERDAM, sails still (farms never move)."""
    a = np.asarray(Image.open(HAND + "/buildings/reiner_ready/windmill.png").convert("RGBA"), np.float32); al = (a[..., 3] > 128) & (a[..., :3].sum(2) > 60)
    s = biggest(Spr(a[..., :3].copy(), al.astype(np.float32))).scale(1.3); s.c = grade(s.c, .55, (.88, .86, .88)); s = cast(snowy(s, 23, .35, 2), .10, .5)
    b = Bld(s); y = b.y; b.put(banner(RED, 62, (24, 17), 1, 9), 178, y + 2).put(snowy(prop("sack").scale(.6), 4), 40, y + 8); return b.done(70)


def orc_market():
    s = key(src("T_market_place/*"), (268, 10, 500, 226)); s.c = grade(s.c, .42, (.72, .66, .63)); s = snowy(s, 151, .75).trim()
    s2 = key(src("T_market_place/*"), (536, 562, 760, 756)); s2.c = grade(s2.c, .42, (.72, .66, .63))
    b = Bld(s); y = b.y; b.put(banner(RED, 96, (38, 27), 1, 2), 22, y - 32).put(banner(RED, 84, (32, 23), 1, 5), 160, y - 26)
    b.put(spikes(5, 3), 30, y + 4).put(spikes(4, 8), 154, y + 2).put(snowy(prop("heap2").scale(.6), 7), 96, y + 4); b.y = y + 4; return b.done(84)


def gate_img(open_):
    im = Image.open(HAND + f"/walls_gates_towers/reiner_ready/gatehouse_{'open' if open_ else 'closed'}.png").convert("RGBA"); a = np.asarray(im, np.float32); s = Spr(a[..., :3], (a[..., 3] > 128).astype(np.float32))
    m = polymask(s.size, [[(0, 0), (192, 0), (192, 63), (0, 63)]]) * s.a; s.c = grade(s.c, .5, (.86, .84, .84)); s.c = recolor(s.c, m, (108, 50, 42)); return s, m


def gate():
    s, m = gate_img(False); s = snow(s, m, .54, 161, 22); s = cast(s, .08, .6); b = Bld(s, (0, 192)); y = b.y
    b.put(drape(RED, 20, 56, 1), 26, y - 26).put(drape(RED, 20, 56, 1, 5), 166, y - 26).put(banner(RED, 60, (28, 20), 1, 4), 96, 6, True); return b.done(60)


def scorch(s, blobs, k=.75):
    h, w = s.a.shape; yy, xx = np.mgrid[0:h, 0:w]; n = noise(h, w, 14, 5, 3); m = np.zeros((h, w))
    for x, y, r in blobs: m = np.maximum(m, np.exp(-((xx - x) ** 2 + ((yy - y) * .8) ** 2) / r ** 2))
    s.c = s.c * (1 - k * smooth(m + (n - .5) * .7, .25, .8))[..., None]; return s


def gate_broken():
    s, m = gate_img(True); h, w = s.a.shape; s = snow(s, m, .46, 162, 22)
    s = scorch(s, [(150, 40, 46), (96, 100, 44), (30, 66, 26)])
    n = noise(h, w, 22, 9, 4); yy, xx = np.mgrid[0:h, 0:w]
    hole = (n + np.exp(-(((xx - 138) / 34) ** 2 + ((yy - 34) / 24) ** 2)) * .55 > .82) & (yy > 6) & (yy < 60)
    gone = yy < 58 - 0 * xx; gone = (xx > 150 + (n - .5) * 60 - yy * .1) & (yy < 62 + (n - .5) * 70)              # collapsed right corner
    s.a = s.a * ~gone; rim = dil(hole, 2) & ~hole
    s.c[hole] = np.array([34, 28, 28]) + ((n[hole] - .5) * 40)[:, None]; s.c[rim] *= .55
    def rafters(d, im):
        for i in range(7): beam(im, ((112 + i * 11) * 4, 8 * 4), ((106 + i * 11.6) * 4, 60 * 4), 11, (64, 50, 44), i)
        beam(im, (110 * 4, 34 * 4), (188 * 4, 38 * 4), 13, (70, 54, 46), 11)
    r = draw4(w, h, rafters); r.a = r.a * (hole | gone) * (yy < 62); s, _, _ = s.over(r, 0, 0)
    s.a[170 - 0:, :] *= 0; s.a[118:, 128:146] *= (xx[118:, 128:146] < 0)                                          # the right door leaf is gone
    b = Bld(Spr(s.c, s.a, s.s), (0, 192)); b.s = cast(b.s, .06, .6); b.y = 170
    def leaf(d, im):
        for i in range(5): beam(im, (4 * 4, (5 + i * 5) * 4), ((44 + (i % 2) * 4) * 4, (3 + i * 5) * 4), 20, (104, 78, 56), i)
        beam(im, (12 * 4, 2 * 4), (15 * 4, 27 * 4), 9, (66, 70, 78), 7); beam(im, (34 * 4, 2 * 4), (36 * 4, 27 * 4), 9, (66, 70, 78), 8)
    b.put(cast(draw4(52, 30, leaf), .05, .3), 118, 180)
    for i, (n_, k, x, y) in enumerate([("heap0", .9, 172, 176), ("heap3", .7, 146, 181), ("heap8", .7, 188, 182), ("heap7", .6, 132, 184), ("heap2", .6, 20, 178), ("heap8", .5, 40, 180), ("heap6", .5, 160, 186), ("heap8", .4, 62, 184)]):
        p = prop(n_).scale(k); p.c = grade(p.c, 1, (.92, .90, 1.0)); b.put(snowy(p, i, .55, 2), x, y)
    return b.done(60)


def wall():
    im = src("T_castlewall/castlewall tileset*"); t = key(im, (0, 0, 64, 144)); a = np.nonzero(t.a[:, 5] > .5)[0]; t = t.crop((0, int(a[0]), 64, int(a[-1]) + 1))
    H = t.size[1]; up = 24; W = 256; h = H + up; sp = Spr(np.zeros((h, W, 3)), np.zeros((h, W)))
    fl = snow_tex(5)[:h, :W] * .93; st = np.tile(t.c[int(H * .30):int(H * .30) + 30], (1, 4, 1))
    for i in range(4): sp.c[0:36, i * 64:i * 64 + 64] = t.c[:36] * .9; sp.a[0:36, i * 64:i * 64 + 64] = t.a[:36]              # rear parapet
    sp.c[30:up + 34] = fl[30:up + 34] * np.linspace(.72, 1.0, up + 4)[:, None, None]; sp.a[30:up + 34] = 1                   # snowed-in wall walk
    for i in range(4): sp, _, _ = sp.over(Spr(t.c, t.a), i * 64, up)
    sp.c = grade(sp.c, .62, (.97, .95, .93)); tri = Spr(np.tile(sp.c, (1, 3, 1)), np.tile(sp.a, (1, 3)))
    cap = np.zeros(tri.a.shape, np.float32); cap[up:up + 34] = (lum(tri.c)[up:up + 34] > 118) & ((tri.c[up:up + 34, :, 2] - tri.c[up:up + 34, :, 1]) < 14); cap[:18] = 1
    tri = snow(tri, cap, .62, 171, 20, 4, .9, False, per=256); y = tri.a.shape[0]
    base = noise(12, 256, 10, 3, 2, True); d = np.tile(base, (1, 3)); q = (np.arange(12)[:, None] / 12 + (d - .5) * .9) > .55       # drift at the foot
    tri.c[y - 12:][q] = (snow_tex(9)[:12, :768 % 512 or 256] if False else np.broadcast_to(SNOW * .95, (12, 768, 3)))[q]
    s = tri.crop((256, 0, 512, y)); return s, (0, y - 30), 256


def walltower():
    s = key(src("T_castlewall_towers/*"), (394, 40, 502, 282)).trim(); s.c = grade(s.c, .62, (.95, .93, .91)); w, h = s.size
    cap = polymask(s.size, [[(0, 0), (w, 0), (w, 92), (0, 92)]]) * (((s.c[..., 2] - s.c[..., 1]) < 12) & (lum(s.c) > 85)); s = cast(s, .16, .55); cap = np.pad(cap, ((0, s.a.shape[0] - h), (0, s.a.shape[1] - w)))
    s = snow(s, cap, .60, 181, 14, 4, .9, False); b = Bld(s, (0, w)); b.put(drape(RED, 20, 56, 1, 4), w / 2, b.y - 30); return b.done(52)


def rubble(w=250, seed=7, big=True):
    """Heap of a collapsed hall: broken lower walls, blocks, burnt beams."""
    rng = np.random.default_rng(seed); H = 150; W = w + 40; b = Spr(np.zeros((H, W, 3)), np.zeros((H, W))); yy, xx = np.mgrid[0:H, 0:W]
    e = 1 - np.sqrt(((xx - W / 2) / (w / 2)) ** 2 + ((yy - 108) / 40) ** 2); g = smooth(e + (noise(H, W, 18, seed, 3) - .5) * .7, 0, .35)
    b.c[:] = np.array([72, 66, 64]) + ((noise(H, W, 4, 8, 2) - .5) * 60)[..., None]; b.a = g * .82
    if big:
        for x0, x1, x, ht in ((8, 104, 34, 92), (104, 186, W - 128, 70)):                                               # stumps of the red hall's walls
            k = key(src("T_castle_mainbuilding/*red roof*"), (x0, 262, x1, 356)); k.c = grade(k.c, .4, (.72, .66, .64)); k = k.scale(1.2); hh, ww = k.a.shape
            top = hh - ht + (noise(1, ww, 44, x0 + 3, 3)[0] - .5) * 110; k.a = k.a * (np.arange(hh)[:, None] > top[None]); k = scorch(k, [(ww / 2, hh * .5, 40)], .5); b, _, _ = b.over(snowy(cast(k, .05, .6), 4, .7), x, 100 - hh)
    items = []
    for i in range(30 if big else 12):
        t = rng.uniform(0, 6.28); r = rng.uniform(0, 1) ** .6; x = W / 2 + np.cos(t) * r * w * .43; y = 112 + np.sin(t) * r * 26; items.append((y, x, i))
    for y, x, i in sorted(items):
        if i % 4 == 3:
            L = int(rng.uniform(34, 66)); a = rng.uniform(-.6, .6)
            p = draw4(L + 12, 40, lambda d, im: beam(im, (6 * 4, (20 - np.sin(a) * L / 2) * 4), ((6 + L * np.cos(a)) * 4, (20 + np.sin(a) * L / 2) * 4), 22, (70, 54, 48), i)); p = cast(p, .04, .3)
        else:
            p = prop("heap" + str(rng.integers(0, 9))); r = np.hypot((x - W / 2) / w, (y - 104) / 70); p = p.scale(rng.uniform(.34, .62) + max(0, .45 - r) * .4)
            if i % 4 == 1: p = biggest(key(src('T_rocks_iso/rocks*'), (432, 621, 511, 691), bg=(107, 77, 49))).scale(rng.uniform(.5, .85)); p = p.flip() if i % 8 == 1 else p; p.c = grade(p.c, .4, (1.3, 1.24, 1.24))
            p.c = grade(p.c, 1, tuple(rng.uniform(.85, 1.15) * np.array((1, .93, .92))))
        bb = p.bbox(); lift = max(0, .32 - np.hypot((x - W / 2) / w, (y - 104) / 70)) * 40
        b, dx, dy = b.over(snowy(p, i, .55, 2), x - (bb[0] + bb[2]) / 2, y - lift - bb[3] + 10)
    q = Bld(b); q.cx = W / 2; q.y = 104 + 34; return q.done(68)


def scaffold():
    W, H = 122, 104; T = (132, 104, 76)

    def fn(d, im):
        P = lambda x, y: (x * 4, y * 4)
        for x in (18, 104): beam(im, P(x, 64), P(x, 14), 18, (104, 82, 62), x)                        # rear posts
        beam(im, P(12, 24), P(110, 24), 16, (104, 82, 62), 3); beam(im, P(14, 62), P(104, 30), 12, (96, 76, 58), 4)
        for i in range(7): beam(im, P(12 + i * 15, 50), P(8 + i * 16.5, 66), 40, (142, 114, 84), 20 + i)     # plank deck
        for x in (10, 60, 112): beam(im, P(x, 100), P(x, 30 if x != 60 else 40), 24, T, x)                 # front posts
        beam(im, P(5, 44), P(117, 44), 20, T, 5); beam(im, P(5, 68), P(117, 68), 20, T, 6); beam(im, P(12, 98), P(58, 48), 14, (120, 94, 70), 7); beam(im, P(110, 98), P(62, 48), 14, (120, 94, 70), 8)
        for y in range(48, 98, 8): beam(im, P(29, y), P(41, y), 8, (146, 116, 84), y)
        beam(im, P(29, 40), P(27, 100), 9, (128, 100, 74), 9); beam(im, P(41, 40), P(43, 100), 9, (128, 100, 74), 10)
    s = cast(snowy(draw4(W, H, fn), 4, .75, 3), .1, .75, .34); b = Bld(s, (0, W)); y = b.y
    b.put(snowy(prop("logs2").scale(.5), 3), 86, y + 5).put(snowy(prop("heap8").scale(.5), 4), 50, y + 6); return b.done(60)


def bridge():
    """Straight stone and plank crossing, 250 px wide, for the fords."""
    k = src("T_rocks_iso/rocks*"); a = np.asarray(Image.open(k).convert("RGB").crop((834, 786, 962, 996)), np.float32); W, H = 256, 200
    bg = np.abs(a - np.array([8, 24, 82])).sum(2) < 60; s = Spr(a, (~bg).astype(np.float32))
    s.c = grade(s.c, .22, (1.05, 1.0, .95)); hh, ww = s.a.shape; b = Spr(np.zeros((H, W, 3)), np.zeros((H, W)))
    deck = s.c[30:hh - 30, 34:92]; dk = np.concatenate([deck, deck[:, ::-1]] * 3, 1)[:, :W - 24]; dk = np.asarray(Image.fromarray(dk.clip(0, 255).astype(np.uint8)).resize((W - 24, H - 30), Image.LANCZOS), np.float32)
    dk = dk - np.stack([blur(dk[..., i], 9) for i in range(3)], -1) + np.array([128, 116, 104]) * np.linspace(1.04, .94, H - 30)[:, None, None]
    b.c[20:H - 10, 12:W - 12] = dk; b.a[20:H - 10, 12:W - 12] = 1
    m = smooth(noise(H, W, 26, 6, 4) + .16 * np.abs(np.arange(W) - W / 2)[None] / (W / 2), .56, .72)[..., None] * .85; b.c = b.c * (1 - m) + snow_tex(3)[:H, :W] * m
    rail = s.crop((0, 0, 31, hh)); rail.a[:, :0] = 0; rail.a[36:hh - 34, :6] = 0; rail.a[36:hh - 34, 21:] = 0; rail.a[hh - 10:] = 0; rail = snowy(rail, 6, 1.0, 3); rail = rail.scale(1.0, H / hh)
    b, _, _ = b.over(rail, 0, 0); b, _, _ = b.over(rail.flip(), W - 31, 0); return b, (W // 2, H // 2)


def flag(team):
    b = Bld(banner(BLUE if team == 0 else RED, 92, (40, 28), team, 3), (4, 8)); return b.done(4)


HUMAN = {"house": human_house, "goldmine": goldmine, "farm": farm, "lumberyard": lumberyard, "quarry": quarry, "barracks": barracks, "archery": archery, "siegeyard": siegeyard, "smithy": smithy, "camp": camp, "tower": lambda: tower(0), "humanhall": lambda: hall(0)}
ORC = {"orchall": lambda: hall(1), "orc_farmhouse": lambda: farm(True), "orc_market": orc_market, "orc_mill": orc_mill, "orc_barracks": orc_barracks, "orc_hut": orc_hut, "orc_tower": lambda: tower(1), "gate": gate, "gate_broken": gate_broken, "wall": wall, "walltower": walltower,
       "rubble": rubble, "scaffold": scaffold, "bridge": bridge, "flag_human": lambda: flag(0), "flag_orc": lambda: flag(1)}
ALL_B = {**HUMAN, **ORC}


def tiered(s, foot, t, name):
    """Tier 2 and 3: the same building grown a little, with pennants and stores around it."""
    k = 1 + .05 * (t - 1); s2 = s.scale(k); b = Bld(s2); fx, fy = foot[0] * k, foot[1] * k; x0, y0, x1, y1 = b.b; hf = Defs_h(name) / 2; y = fy + hf
    b.put(banner(BLUE, 58, (24, 17), 0, 11), x1 - 6, y + 4)
    b.put(snowy(prop("crate").scale(.42), t), x1 - 26, y + 9)
    if t == 3: b.put(banner(BLUE, 58, (24, 17), 0, 12), x0 + 4, y + 5).put(snowy(prop("hay").scale(.45), 4), x0 + 26, y + 10).put(snowy(prop("sack").scale(.5), 4), x1 - 44, y + 11)
    q = b.s; bb = q.bbox(True); q = q.crop(bb); return q, (round(fx + b.ox - bb[0]), round(fy + b.oy - bb[1]))


def defs():
    t = open(f"{ROOT}/sim/defs.gd").read(); b = t[t.index("const BUILDINGS"):t.index("const BUILD_ORDER")]; u = t[t.index("const UNITS"):t.index("const VETERANS")]
    bl = {m[0]: (int(m[1]), int(m[2])) for m in re.findall(r'"sprite": "(\w+)", "w": (\d+), "h": (\d+)', b)}
    return bl, sorted(set(re.findall(r'"sprite": "(\w+)"', u)))


def Defs_h(n): return defs()[0].get(n, (0, 60))[1]


def one_building(n):
    r = ALL_B[n](); s, foot = r[0], r[1]; e = {"foot": [int(foot[0]), int(foot[1])]}
    if len(r) > 2: e["tile_w"] = r[2]
    out = {n: e}; save_png(s.image(), f"{OUT}/buildings/{n}.png")
    if n in HUMAN:
        for t in (2, 3):
            q, f = tiered(s, foot, t, n); save_png(q.image(), f"{OUT}/buildings/{n}_{t}.png", 256); out[f"{n}_{t}"] = {"foot": [int(f[0]), int(f[1])]}
    for k in out: out[k]["size"] = list(Image.open(f"{OUT}/buildings/{k}.png").size)
    return out


def buildings():
    """BUILD_ONLY=name,name rebuilds just those."""
    only = os.environ.get("BUILD_ONLY"); res = json.load(open(f"{OUT}/buildings/buildings.json")) if only else {}
    with Pool() as p:
        for r in p.imap(one_building, only.split(",") if only else list(ALL_B)): res.update(r)
    dump(res, f"{OUT}/buildings/buildings.json")


# ------------------------------------------------------------------ DECOR
def decor():
    T2, T1, RK = "T_trees2/*", "Ttrees/*", "T_rocks_iso/rocks*"
    pine = lambda c: grade(recolor(c, (c[..., 1] > c[..., 0] * 1.05).astype(np.float32), (50, 72, 60), 1.0, .8), .62)
    bare = lambda c: grade(c, .55, (.72, .68, .68)); rock = lambda c: grade(c, .5, (.86, .85, .87))
    L = [("pine_a", "tree", T2, (408, 3, 489, 120), 1.28, pine, .74), ("pine_b", "tree", T2, (27, 135, 105, 249), 1.22, pine, .68), ("pine_c", "tree", T2, (153, 132, 231, 249), 1.10, pine, .82),
         ("pine_d", "tree", T1, (18, 387, 105, 498), 1.30, pine, .66), ("pine_e", "tree", T1, (21, 768, 111, 897), 1.22, pine, .60),
         ("bare_a", "tree", T2, (402, 396, 495, 504), 1.16, bare, .52), ("bare_b", "tree", T2, (273, 519, 369, 630), 1.18, bare, .52), ("bare_c", "tree", T2, (18, 645, 111, 762), 1.12, bare, .52), ("bare_d", "tree", T1, (402, 135, 483, 234), 1.15, bare, .5),
         ("rock_a", "rock", RK, (0, 513, 204, 702), .92, rock, 0), ("rock_b", "rock", RK, (207, 512, 414, 688), .92, rock, 0), ("rock_c", "rock", RK, (150, 711, 282, 873), 1, rock, 0), ("rock_d", "rock", RK, (513, 147, 666, 315), 1.15, rock, 0), ("rock_e", "rock", RK, (771, 3, 891, 126), .75, rock, 0), ("rock_f", "rock", RK, (267, 888, 372, 966), .6, rock, 0),
         ("bush_a", "bush", T2, (21, 906, 72, 960), .9, bare, .5), ("bush_b", "bush", T2, (120, 909, 171, 963), .9, bare, .5), ("bush_c", "bush", T1, (405, 654, 489, 750), .62, bare, .5), ("bush_d", "bush", T1, (417, 417, 483, 507), .72, pine, .62)]
    S = {}
    for i, (n, kind, pat, box, k, fn, am) in enumerate(L):
        s = biggest(key(src(pat), (max(0, box[0] - 3), max(0, box[1] - 3), box[2] + 26, box[3] + 16), bg=(107, 77, 49) if kind == "rock" else None))
        s.c = fn(s.c); s = s.scale(k)
        if kind in ("tree", "bush"): s = tree_snow(s, am, 200 + i, fn is bare)
        else:
            l = blur(lum(s.c), 1.5); top = smooth(l - blur(l, 14), -14, 16); h, w = s.a.shape; n_ = noise(h, w, 24, 300 + i, 4)
            bb = s.bbox(); up = 1 - (np.arange(h) - bb[1])[:, None] / (bb[3] - bb[1]); cov = smooth(top * .75 + n_ * .8 + up * .25, 1.02, 1.22) * (s.a > .5)
            t = SNOW * (.95 + .035 * np.clip((lum(s.c) - l) / 20, -1, 1) + (n_ - .5) * .25)[..., None]; s.c = s.c * (1 - cov[..., None]) + t * cov[..., None]; s = snowy(s, i, .9, 4)
        S[n] = (s, kind)
    for n, p, k in (("logs", "logs1", .8), ("logs_b", "logs2", .72), ("crate", "crate", .62), ("crates", "crate_open", .60), ("cart", "cart", .74), ("hay", "hay", .8), ("sack", "sack", .7), ("wagon", "wagon1", .9), ("stones", "heap5", .7), ("stones_b", "heap8", .7)):
        S[n] = (snowy(prop(p).scale(k), len(n), .8, 3), "prop")
    st = key(src(RK), (435, 624, 509, 690), bg=(107, 77, 49)); st.c = rock(st.c); S["blocks"] = (snowy(st.scale(.7), 3), "prop")
    S["stump"] = (snowy(stump(), 4, 1.0, 3), "prop"); S["spikes"] = (spikes(5, 13), "prop"); S["target"] = (target(), "prop")
    items = []
    for n, (s, kind) in S.items():
        s = s.trim(); b = s.bbox(); y = b[3]; row = s.a[max(0, y - 10):y].max(0) > .3; xs = np.nonzero(row)[0]
        fx = xs.mean() if kind == "tree" else (b[0] + b[2]) / 2; fy = y - (4 if kind == "tree" else (y - b[1]) * (.30 if kind == "rock" else .18)); items.append((n, kind, s.image(), int(fx), int(fy)))
    items.sort(key=lambda t: -t[2].height); W = 1024; x = y = h = 0; out = Image.new("RGBA", (W, 2048)); J = {}
    for n, kind, im, fx, fy in items:
        if x + im.width > W: x = 0; y += h + 2; h = 0
        out.paste(im, (x, y)); J[n] = {"rect": [x, y, im.width, im.height], "foot": [fx, fy], "kind": kind}; x += im.width + 2; h = max(h, im.height)
    save_png(out.crop((0, 0, W, y + h)), f"{OUT}/terrain/decor.png"); dump(J, f"{OUT}/terrain/decor.json")


def stump():
    def fn(d, im):
        beam(im, (12 * 4, 20 * 4), (12 * 4, 6 * 4), 64, (104, 82, 64), 3); d.polygon([(4 * 4, 18 * 4), (20 * 4, 18 * 4), (24 * 4, 23 * 4), (14 * 4, 21 * 4), (1 * 4, 24 * 4)], fill=(80, 62, 50, 255)); d.ellipse((4 * 4, 3 * 4, 20 * 4, 10 * 4), fill=(176, 148, 112, 255)); d.ellipse((8 * 4, 5 * 4, 16 * 4, 8.4 * 4), outline=(132, 106, 78, 255), width=3)
    return cast(draw4(26, 26, fn), .3, .4)


def unit_shadow(a, sh, soft=0):
    """Split a keyed unit frame (float RGBA array) into colour and soft shadow. `sh` = shadow colour, None = guess."""
    if sh is None:
        o = a[a[..., 3] > 250][:, :3].astype(int); v, n = np.unique(o, axis=0, return_counts=True); g = v.max(1) < 50; sh = v[g][np.argmax(n[g])]
    d = np.abs(a[..., :3] - np.array(sh)).sum(2); m = (d < 9) & (a[..., 3] > 0)
    q = np.pad(m.astype(np.float32), 1); nb = sum(q[1 + dy:q.shape[0] - 1 + dy, 1 + dx:q.shape[1] - 1 + dx] for dy in (-1, 0, 1) for dx in (-1, 0, 1))
    m &= nb >= 3; al = a[..., 3] / 255 * ~m
    lone = (al > 0) & (al < .95) & (a[..., :3].sum(2) < 110) & dil(m); al = np.where(lone, 0, al)                 # dark half-transparent rim of the shadow
    return Spr(a[..., :3], al, blur((m | lone).astype(np.float32), .8) * .44)


# ------------------------------------------------------------------ UNITS
DIRS = ["e", "se", "s", "sw", "w", "nw", "n", "ne"]
STOP = {"s": 0, "sw": 1, "w": 2, "nw": 3, "n": 4, "ne": 5, "e": 6, "se": 7}    # order of Reiner's 8 "stopped" frames
ANG = {d: i * np.pi / 4 for i, d in enumerate(DIRS)}
CELL = 160                                                                  # work canvas; source cells are centred on it


def hues(c):
    r, g, b = c[..., 0], c[..., 1], c[..., 2]; mx = c.max(2); mn = c.min(2)
    sa = (mx - mn) / np.maximum(mx, 1); teal_ = (b > r) & (g > r) & (np.abs(g - b) < np.maximum(14, mx * .32))
    return {"cyan": teal_ & (sa >= .55) & (mx > 40), "cape": teal_ & (sa > .10) & ((sa < .55) | (mx <= 40)), "blue": (b > r + 24) & (b > g + 14), "green": (g > r * 1.18 + 4) & (g > b * 1.12 + 3), "yellow": (r > 90) & (g > r * .66) & (b < g * .72),
            "red": (r > 40) & (r > g * 1.9) & (r > b * 1.9), "skin": (r > 80) & (r > g * 1.08) & (g > b * 1.02) & (r - b > 24) & (g > r * .52), "pink": (r > 60) & (r >= g * 1.04) & (b > g * 1.0) & (mx - mn > 8), "brown": (r > 30) & (r > g * 1.25) & (g > b * 1.15) & (r < 175), "grey": (mx - mn < 26)}


def paint(c, *rules, sat=.78, mul=(1, 1, 1), gam=1.0):
    """rules: (hue class, target rgb, gamma). Tints that hue class, keeps light and shade, then mutes everything."""
    H = hues(c)
    for h, rgb, g in rules:
        m = H[h].astype(np.float32); l = lum(c); k = (l / REF.get(h, 95)) ** g; t = np.clip(k[..., None] * np.array(rgb, np.float32), 0, 255); c = c + (t - c) * m[..., None]
    return grade(c, sat, mul, gam)


REF = {"cyan": 105, "cape": 62, "blue": 60, "green": 72, "yellow": 165, "red": 52, "skin": 160, "pink": 130, "brown": 85, "grey": 110}
P = "units/"
# sprite: pack, {anim: (file prefix, fps, loop)}, recolour
UNIT = {
    "dyson": ("T_barbarian_king", dict(idle="paused", walk="*rennt", attack="attack", death="kippt um"), lambda c: paint(c, ("red", (46, 70, 118), .9), ("green", (92, 70, 50), 1), sat=.85)),
    "builder": ("T_builder", dict(idle="paused", walk="walking", attack="nailing", work="nailing endless", death=None), lambda c: paint(c, ("yellow", (134, 98, 62), 1), ("green", (150, 142, 124), .3), ("red", (120, 104, 84), .3), sat=.7)),
    "archer": ("T_blue_archer", dict(idle="paused", walk="running", attack="shooting", death="tipping over"), lambda c: paint(c, ("pink", (62, 84, 124), 1), ("blue", (54, 72, 108), .9), sat=.8)),
    "shieldman": ("T_swordstan_shield", dict(idle="stopped", walk="running", attack="attack", death="tipping over"), lambda c: paint(c, ("cyan", (92, 112, 138), 1), ("cape", (66, 72, 84), 1), ("green", (74, 76, 84), 1), sat=.75)),
    "swordsman": ("Tswordstan", dict(idle="*steht", walk="*rennt", attack="attack", death="*kippt um"), lambda c: paint(c, ("cyan", (52, 84, 136), 1), ("cape", (34, 47, 74), 1), ("green", (96, 82, 66), 1), sat=.82)),
    "footman": ("T_soldier", dict(idle="stopped", walk="running", attack="throwing", death="tipping over"), lambda c: paint(c, ("green", (46, 62, 88), 1), ("cape", (40, 54, 78), 1), sat=.8)),
    "axeman": ("Taxestan", dict(idle="*steht", walk="*rennt", attack="attack", death="*kippt um"), lambda c: paint(c, ("cyan", (118, 92, 66), 1), ("cape", (70, 58, 50), 1), ("green", (58, 72, 96), 1), sat=.75)),
    "healer": ("Tmonk", dict(idle="*steht", walk="*uft", attack="*betet", death=None), lambda c: paint(robe(c), sat=.8)),
    "farmer": ("T_farmer", dict(idle="stopped", walk="walking", attack="sowing", work="harvest", death=None), lambda c: paint(c, sat=.62)),
    "lumberjack": ("T_lumberjack", dict(idle="*with axe 96*/stopped", walk="*with axe 96*/walking", attack="felling tree", work="felling tree", carry="walking with trunk", death=None), lambda c: paint(c, ("green", (84, 88, 60), 1), sat=.75)),
    "miner": ("T_darkdwarf", dict(idle="looking", walk="walking", attack="attack", work="attack", death="tipping over"), lambda c: paint(c, sat=.68)),
    "knight": ("T_blue_knight", dict(idle="*battle*/paused", walk="*battle*/running", attack="attack", death="tipping over"), lambda c: paint(c, ("blue", (48, 66, 112), .9), sat=.75)),
    "orc": ("T_harrytheorc", dict(idle="paused", walk="running", attack="attack", death="tipping over"), lambda c: paint(c, ("green", (74, 90, 46), 1), sat=.8, mul=(1.05, .98, .92))),
    "orc_archer": ("T_green_archer", dict(idle="paused", walk="running", attack="shooting", death="tipping over"), lambda c: paint(c, ("green", (96, 58, 40), 1), ("cyan", (92, 80, 66), 1), ("cape", (64, 56, 48), 1), ("pink", (104, 84, 62), 1), ("blue", (88, 72, 56), 1), ("skin", (112, 128, 66), 1), sat=.82, mul=(1, .97, .92))),
    "ogre": ("T_ogre", dict(idle="looking", walk="running", attack="attack", death="tipping over"), lambda c: paint(c, ("pink", (126, 122, 92), 1), ("green", (44, 40, 38), 1), sat=.8)),
    "warg": ("T_grey_wolf", dict(idle="*steht", walk="*rennt", attack="wolf attack", death="tipping over"), lambda c: grade(c, 1, (.70, .63, .57), 1.15)),
    "troll": ("T_ice_troll", dict(idle="paused", walk="walking", attack="attack", death="disintegrate"), lambda c: paint(c, ("blue", (70, 80, 98), .8), ("cape", (54, 60, 72), .9), sat=.42, mul=(.70, .73, .78), gam=1.15)),
    "zazi": ("T_ogre", dict(idle="looking", walk="running", attack="attack", death="tipping over"), lambda c: paint(c, ("brown", (150, 26, 22), .9), ("pink", (78, 86, 62), 1.2), ("green", (168, 30, 24), .8), ("yellow", (150, 122, 84), 1), sat=.95, mul=(.96, .90, .86))),
}
FPS = {"idle": 7, "walk": 13, "attack": 14, "death": 12, "work": 11, "carry": 10}


def robe(c):
    l = lum(c); m = ((c[..., 1] > c[..., 0] - 2) & (l < 170)).astype(np.float32); t = np.clip((l / 46)[..., None] ** .8 * np.array([108, 101, 90]), 0, 240); return c + (t - c) * m[..., None]


def unit_frames(pack, pat, d):
    base = f"{SRC}/units/{pack}/**/"; pat = pat if "/" in pat else "*/" + pat if pack != "Tmonk" else pat
    fs = sorted(f for f in glob.glob(base.replace("**/", "") + pat + f" {d}[0-9]*.bmp") + glob.glob(base.replace("**/", "") + pat + f"{d}[0-9]*.bmp"))
    if fs: return fs
    fs = sorted(glob.glob(base.replace("**/", "") + pat + "[0-9]*.bmp")) or sorted(glob.glob(base.replace("**/", "") + pat + " [0-9]*.bmp"))
    if len(fs) != 8: raise FileNotFoundError(f"{pack} {pat} {d}: {len(fs)}")
    return [fs[STOP[d]]]


def unit_key(path, sh):
    a = np.asarray(Image.open(path).convert("RGB")).astype(np.int32); k = a[0, 0]; al = (np.abs(a - k).sum(2) > 6) * 255.0
    s = unit_shadow(np.dstack([a.astype(np.float32), al]), sh); w, h = s.size
    # sheets are hard-cut: soften lone corner pixels, and drop a rim in the background tone
    q = blur(s.a, .6); s.a = np.where(s.a > 0, np.clip(q * 1.45, .55, 1), 0)
    l, t = (CELL - w) // 2, (CELL - h) // 2; return s.pad(l, t, CELL - w - l, CELL - h - t)


def shadow_colour(fs):
    a = np.concatenate([np.asarray(Image.open(f).convert("RGB")).reshape(-1, 3) for f in fs[:6]]); k = a[0]; v, n = np.unique(a, axis=0, return_counts=True)
    g = (v.max(1) < 62) & (np.abs(v.astype(int) - k).sum(1) > 12); return v[g][np.argmax(n[g])].astype(int)


def fall(s, d, n=8):
    """Short collapse made from a standing frame: tip over around the feet, settle, lie still."""
    x0, y0, x1, y1 = s.bbox(); px, py = (x0 + x1) / 2, y1 - 3; side = 1 if d in ("e", "se", "ne", "n") else -1; out = []
    im = s.solid(); sq = {"s": .72, "n": .72}.get(d, .82)
    for i in range(n):
        t = i / (n - 1); a = 84 * min(1, t * 1.15) ** 1.8; r = np.asarray(im.rotate(a * side, Image.BICUBIC, center=(px, py)), np.float32); f = Spr(r[..., :3], r[..., 3] / 255)
        k = 1 - (1 - sq) * t; m = f.scale(1, k); c = Spr(np.zeros_like(f.c), np.zeros_like(f.a)); oy = int(round(py - py * k)); hh = m.size[1]
        c.c[oy:oy + hh] = m.c[:CELL - oy]; c.a[oy:oy + hh] = m.a[:CELL - oy]
        c.c *= 1 - .10 * t; bb = c.bbox(); dy = int(round(4 * t)); sh = np.roll(c.a, (3, 3), (0, 1)); sh = blur(sh, 1.2) * .4 * t + s.s * (1 - t); c.s = sh; out.append(c)
    return out


def spear(s, d, mode, i, n):
    """The militia man carries and throws a long spear (drawn in, the source has none)."""
    a = ANG[d] + np.pi / 2; x0, y0, x1, y1 = s.bbox(); hx, hy = CELL / 2 + np.cos(a) * 10, y1 - 22 + np.sin(a) * 4; behind = np.sin(a) < -.05
    f = (np.cos(ANG[d]), np.sin(ANG[d]) * .72)
    if mode == "attack":
        if i >= 6: return s                                                    # thrown
        q = min(1, i / 4); hy -= 24 * q; bx, by = f[0], f[1] - .35 * (1 - q); L = 30; p0 = (hx - bx * L * .9 - f[0] * 7 * q, hy - by * L * .9); p1 = (hx + bx * L - f[0] * 7 * q, hy + by * L); behind = False
    else: p0, p1 = (hx - f[0] * 5, hy + 21), (hx + f[0] * 9, hy - 40)
    im = Image.new("RGBA", (CELL * 3, CELL * 3)); dr = ImageDraw.Draw(im); S = lambda p: (p[0] * 3, p[1] * 3)
    dr.line([S(p0), S(p1)], fill=(74, 56, 40, 255), width=6); dr.line([S((p0[0] - .4, p0[1] - .4)), S((p1[0] - .4, p1[1] - .4))], fill=(136, 106, 74, 255), width=3)
    u = np.array([p1[0] - p0[0], p1[1] - p0[1]]); u /= np.linalg.norm(u); v = np.array([-u[1], u[0]]); e = np.array(p1)
    dr.polygon([S(e + v * 2.4), S(e + u * 10), S(e - v * 2.4), S(e - u * 2)], fill=(176, 186, 198, 255)); dr.line([S(e - u), S(e + u * 9)], fill=(226, 232, 238, 255), width=2)
    t = np.asarray(im.resize((CELL, CELL), Image.LANCZOS), np.float32); w = Spr(t[..., :3], t[..., 3] / 255); w.s = blur(np.roll(w.a, (3, 5), (0, 1)), 1) * .0
    if behind: r, _, _ = w.over(s, 0, 0); return r
    r, _, _ = s.over(w, 0, 0); return r


def pack_unit(name, anims):
    """anims: {name: ({dir: [Spr..]}, fps, loop)} -> trimmed sheet + json. All frames share one cell, feet on `foot`."""
    boxes = [f.bbox(True) for a in anims.values() for fr in a[0].values() for f in fr]; x0, y0 = min(b[0] for b in boxes), min(b[1] for b in boxes); x1, y1 = max(b[2] for b in boxes), max(b[3] for b in boxes)
    st = [anims["idle"][0][d][0].bbox() for d in ("e", "w", "s", "n")]; fy = int(round(np.mean([st[0][3], st[1][3]]))) - 3; fx = CELL // 2
    if name == "warg": fy = int(round((st[0][3] + st[2][3] + st[3][3]) / 3)) - 8
    w, h = x1 - x0, y1 - y0; cols = max(len(a[0]["e"]) for a in anims.values()); rows = 8 * len(anims); J = {}; r = 0
    if h * rows > 4096:                                                          # shave the emptiest outer rows (tips of shadows)
        t = np.sum([(f.a + f.s).sum(1) for a in anims.values() for fr in a[0].values() for f in fr], 0)
        while (y1 - y0) * rows > 4096:
            if t[y0] < t[y1 - 1]: y0 += 1
            else: y1 -= 1
        h = y1 - y0
    assert w * cols <= 4096 and h * rows <= 4096, (name, w, h, cols, rows)
    sh = Image.new("RGBA", (w * cols, h * rows))
    for an, (fr, fps, loop) in anims.items():
        for i, d in enumerate(DIRS):
            for k, f in enumerate(fr[d]): sh.paste(f.crop((x0, y0, x1, y1)).image(), (k * w, (r + i) * h))
        J[an] = {"row": r, "n": len(fr["e"]), "fps": fps, "loop": loop}; r += 8
    save_png(sh, f"{OUT}/units/{name}.png", 256); dump({"cell": [w, h], "foot": [fx - x0, fy - y0], "anims": J}, f"{OUT}/units/{name}.json"); return name


def one_unit(name):
    if name == "catapult": return catapult()
    pack, A, fn = UNIT[name]; cache = {}; res = {}; sh = shadow_colour(unit_frames(pack, A["walk"], "e"))
    for an, pat in A.items():
        if pat is None: continue
        if pat in cache: res[an] = res_alias(res, cache[pat]); continue
        fr = {}
        for d in DIRS:
            fr[d] = [unit_key(p, sh) for p in unit_frames(pack, pat, d)]
            for s in fr[d]: s.c = fn(s.c)
            if name == "footman" and an != "death": fr[d] = [spear(s, d, an, i, len(fr[d])) for i, s in enumerate(fr[d])]
        res[an] = (fr, FPS[an], an not in ("attack", "death")); cache[pat] = an
    if A["death"] is None: res["death"] = ({d: fall(res["idle"][0][d][0], d) for d in DIRS}, 12, False)
    alias = {a: b for a, b in res.items() if b[0] == "alias"}; order = [a for a in ("idle", "walk", "attack", "death", "work", "carry") if a in res and a not in alias]
    pack_unit(name, {a: res[a] for a in order})
    if alias:
        p = f"{OUT}/units/{name}.json"; j = json.load(open(p))
        for a, b in alias.items(): j["anims"][a] = dict(j["anims"][b[1]], loop=True, fps=FPS[a])
        dump(j, p)
    return name


def res_alias(res, src_name): return ("alias", src_name)


def catapult():
    F = frames_of(HAND + "/siege/reiner_spear_catapult.png"); A = {a: {} for a in ("idle", "walk", "attack", "death")}; rng = np.random.default_rng(4)
    def conv(im):
        s = unit_shadow(np.asarray(im, np.float32), None); s.c = grade(s.c, .55, (.86, .82, .78)); w, h = s.size; return s.pad((CELL - w) // 2, (CELL - h) // 2, CELL - w - (CELL - w) // 2, CELL - h - (CELL - h) // 2)
    for d in DIRS:
        i0 = conv(F["idle_" + d][0]); A["idle"][d] = [i0]; A["attack"][d] = [conv(f) for f in F["shooting_" + d]]
        wk = []
        for t in range(4):
            s = i0.copy(); r = np.asarray(s.solid().rotate((0, .9, 0, -.9)[t], Image.BICUBIC, center=(80, 100)), np.float32); s.c = r[..., :3]; s.a = np.roll(r[..., 3] / 255, (0, -1, 0, -1)[t], 0); s.c = np.roll(s.c, (0, -1, 0, -1)[t], 0); wk.append(s)
        A["walk"][d] = wk
        x0, y0, x1, y1 = i0.bbox(); yy, xx = np.mgrid[0:CELL, 0:CELL]; pts = [(rng.uniform(x0, x1), rng.uniform(y0, y1)) for _ in range(11)]
        cell = np.argmin([np.hypot(xx - x, yy - y) + (noise(CELL, CELL, 9, i, 2) - .5) * 16 for i, (x, y) in enumerate(pts)], 0); out = []; mv = [(rng.uniform(-1, 1), rng.uniform(-60, 60), rng.uniform(3, 13)) for _ in pts]
        for t in range(9):
            k = (t / 8) ** .8; o = Spr(np.zeros((CELL, CELL, 3)), np.zeros((CELL, CELL)))
            for i in np.argsort([p[1] for p in pts]):
                if (cell == i).sum() == 0: continue
                q = i0.copy(); q.a = q.a * (cell == i); q.s *= 0; px, py = pts[i]; dx, rot, hop = mv[i]; dx = dx * 9 + (px - 80) * .35
                r = np.asarray(q.solid().rotate(rot * k, Image.BICUBIC, center=(px, py), translate=(int(dx * k), int((y1 - 5 - py) * .62 * k ** 1.6 - hop * np.sin(k * 3.14)))), np.float32); o, _, _ = o.over(Spr(r[..., :3], r[..., 3] / 255), 0, 0)
            o.c *= 1 - .42 * k; o.s = blur(np.roll(o.a, (3, 3), (0, 1)), 1.5) * .4; out.append(o)
        A["death"][d] = out
    pack_unit("catapult", {"idle": (A["idle"], 6, True), "walk": (A["walk"], 6, True), "attack": (A["attack"], 10, False), "death": (A["death"], 12, False)})
    # bolt in the 8 directions; row 0 points right, so one frame can also be rotated freely
    fr = {}
    for d in DIRS:
        a = ANG[d]; u = np.array([np.cos(a), np.sin(a) * .8]); 
        def fn(dr, im):
            c = np.array([22 * 4, 22 * 4.]); p, e = c - u * 17 * 4, c + u * 13 * 4; dr.line([tuple(p), tuple(e)], fill=(70, 52, 38, 255), width=13); dr.line([tuple(p - 2), tuple(e - 2)], fill=(142, 110, 76, 255), width=6); n = np.array([-u[1], u[0]]); n /= np.linalg.norm(n)
            dr.polygon([tuple(e + n * 13), tuple(e + u * 32), tuple(e - n * 13)], fill=(168, 178, 190, 255)); dr.polygon([tuple(p + n * 14 - u * 10), tuple(p + u * 26), tuple(p - n * 14 - u * 10)], fill=(150, 60, 48, 255))
        fr[d] = draw4(44, 44, fn)
    sh = Image.new("RGBA", (44, 44 * 8)); [sh.paste(fr[d].image(), (0, i * 44)) for i, d in enumerate(DIRS)]; save_png(sh, f"{OUT}/units/projectile.png"); dump({"cell": [44, 44], "foot": [22, 22], "anims": {"idle": {"row": 0, "n": 1, "fps": 1, "loop": True}}}, f"{OUT}/units/projectile.json"); return "catapult"


def unzip_units():
    for z in sorted(glob.glob(f"{HAND}/units/_reiner_source_zips/*.zip")):
        to = f"{SRC}/units/" + os.path.basename(z)[:-4].replace(" ", "_")
        if not os.path.isdir(to) and os.path.basename(to) in {u[0] for u in UNIT.values()}:
            with zipfile.ZipFile(z) as f: f.extractall(to)


def units():
    unzip_units(); only = os.environ.get("ONLY"); L = [n for n in list(UNIT) + ["catapult"] if not only or n in only.split(",")]
    with Pool() as p:
        for n in p.imap_unordered(one_unit, L, 1): print("  unit", n, flush=True)


# ------------------------------------------------------------------ PORTRAITS
def disc(im_fg, seed=1, tone=(44, 50, 60)):
    """Round 128 px medallion: dark ground, subject, vignette, thin bronze rim."""
    S = 256; yy, xx = np.mgrid[0:S, 0:S] + .5; r = np.hypot(xx - S / 2, yy - S / 2); n = noise(S, S, 60, seed, 4); g = np.clip(1.25 - np.hypot(xx - 100, yy - 86) / 190, .25, 1.2) * (.8 + .4 * n)
    bg = np.array(tone, np.float32) * g[..., None]; f = np.asarray(im_fg, np.float32); A = f[..., 3:] / 255; c = bg * (1 - A) + f[..., :3] * A; c *= np.clip(1.32 - r / 128 * .52, 0, 1)[..., None]
    rim = smooth(r, 113.5, 116) * (1 - smooth(r, 124, 126)); lit = np.clip(1.0 - ((xx - 128) + (yy - 128)) / 230, .45, 1.6) * (.55 + .6 * np.clip(1 - np.abs(r - 119) / 6, 0, 1))
    c = c * (1 - rim[..., None]) + (np.array([152, 116, 70]) * lit[..., None]) * rim[..., None]; line = np.exp(-((r - 113) / 1.6) ** 2); c *= (1 - .75 * line)[..., None]
    a = 1 - smooth(r, 125, 127); return Image.fromarray(np.dstack([c, a * 255]).clip(0, 255).astype(np.uint8), "RGBA").resize((128, 128), Image.LANCZOS)


def fit(sp, box, S=256, sharp=1):
    """Crop box of a sprite enlarged to the S px medallion canvas."""
    x, y, w = box; im = sp.solid(); k = S / w; W, H = im.size
    p = Image.new("RGBA", (W + 2 * int(w), H + 2 * int(w))); p.paste(im, (int(w), int(w))); r = p.crop((round(x + int(w)), round(y + int(w)), round(x + int(w) + w), round(y + int(w) + w)))
    a = np.asarray(r); pm = np.dstack([a[..., :3] * (a[..., 3:] / 255.), a[..., 3]]); 
    pm = pm.astype(np.float32)
    if k > 2:                                                                 # soft painted enlargement: no pixel steps
        import cv2
        n0 = pm.shape[0]; big = cv2.resize(pm, (S * 2, S * 2), interpolation=cv2.INTER_CUBIC); q = S * 2 / n0
        big = cv2.GaussianBlur(big, (0, 0), q * .52)
        for _ in range(3):                                                    # flow smoothing: blur, then pull edges tight again
            big = cv2.GaussianBlur(big, (0, 0), q * .28); wide = cv2.GaussianBlur(big, (0, 0), q * .75); big = big + .75 * (big - wide)
        pm = cv2.resize(big, (S, S), interpolation=cv2.INTER_AREA); g = cv2.GaussianBlur(np.random.default_rng(4).normal(0, 1, (S, S)).astype(np.float32), (0, 0), 1.4) * 9
        pm[..., :3] += g[..., None] * (pm[..., 3:] / 255)
    elif pm.shape[0] < S: pm = np.dstack([np.asarray(Image.fromarray(pm[..., i]).resize((S, S), Image.LANCZOS)) for i in range(4)])
    if pm.shape[0] > S: return r.resize((S, S), Image.LANCZOS)
    al = np.clip((pm[..., 3] - 70) * 1.9, 0, 255); c = pm[..., :3] / np.maximum(pm[..., 3:], 40) * 255
    return Image.fromarray(np.dstack([c, al]).clip(0, 255).astype(np.uint8), "RGBA")


def epx(a):
    """Scale2x with a colour tolerance."""
    p = np.pad(a, ((1, 1), (1, 1), (0, 0)), mode="edge"); A, D, C, B = p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]; T = 48
    eq = lambda u, v: np.abs(u - v).sum(2) < T
    o = np.repeat(np.repeat(a, 2, 0), 2, 1)
    for (yy, xx, u, v, w, z) in ((0, 0, C, A, D, B), (0, 1, A, B, C, D), (1, 0, D, C, B, A), (1, 1, B, D, A, C)):
        m = eq(u, v) & ~eq(u, w) & ~eq(v, z); q = o[yy::2, xx::2]; q[m] = ((u + v) / 2)[m]
    return o


def check():
    bl, us = defs(); bad = []; tot = 0
    def ok(c, m): bad.append(m) if not c else None
    for u in us + ["projectile"]:
        p = f"{OUT}/units/{u}"
        if not (os.path.exists(p + ".png") and os.path.exists(p + ".json")): bad.append("missing " + p); continue
        j = json.load(open(p + ".json")); W, H = Image.open(p + ".png").size; w, h = j["cell"]; ok(W % w == 0 and H % h == 0 and max(W, H) <= 4096, u + " size"); ok(0 <= j["foot"][0] < w and 0 <= j["foot"][1] < h, u + " foot")
        for a, q in j["anims"].items(): ok(q["n"] * w <= W and (q["row"] + 8) * h <= H, f"{u} {a} outside sheet")
        if u != "projectile": ok({"idle", "walk", "attack", "death"} <= set(j["anims"]), u + " anims")
    B = json.load(open(f"{OUT}/buildings/buildings.json"))
    for b in list(bl) + ["rubble", "wall", "walltower", "gate_broken", "scaffold", "flag_human", "flag_orc", "bridge"]:
        ok(b in B and os.path.exists(f"{OUT}/buildings/{b}.png"), "missing building " + b)
    for b, q in B.items():
        W, H = Image.open(f"{OUT}/buildings/{b}.png").size; ok([W, H] == q["size"] and 0 <= q["foot"][0] < W and 0 <= q["foot"][1] < H, b + " json")
    for t in ("snow", "dirt", "rock", "ice", "field"): ok(Image.open(f"{OUT}/terrain/{t}.png").size == (512, 512), t)
    W, H = Image.open(f"{OUT}/terrain/decor.png").size
    for n, q in json.load(open(f"{OUT}/terrain/decor.json")).items(): x, y, w, h = q["rect"]; ok(x + w <= W and y + h <= H and q["kind"] in ("tree", "rock", "bush", "prop"), "decor " + n)
    for f in ("fire", "explosion", "smoke", "firework", "dust", "debris", "magic"):
        j = json.load(open(f"{OUT}/fx/{f}.json")); W, H = Image.open(f"{OUT}/fx/{f}.png").size; ok(j["cols"] * j["cell"][0] == W and -(-j["n"] // j["cols"]) * j["cell"][1] == H, "fx " + f)
    for d in ("units", "buildings", "terrain", "fx"):
        z = sum(os.path.getsize(p) for p in glob.glob(f"{OUT}/{d}/*") if not p.endswith(".import")); tot += z; print(f"  {d}: {z / 1e6:.2f} MB")
    ok(tot < 18e6, "over budget"); print(f"  total {tot / 1e6:.2f} MB"); print("CHECK", "OK" if not bad else "FAILED: " + "; ".join(bad)); return not bad


STAGES = {"fx": fx, "terrain": terrain, "buildings": buildings, "decor": decor, "units": units, "check": check}

if __name__ == "__main__":
    unpack()
    want = [a for a in sys.argv[1:]] or list(STAGES)
    for s in want:
        r = STAGES[s](); print("done", s, flush=True)
        if r is False: sys.exit(1)
