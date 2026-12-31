"""Frames of the minimap, one per city, carved from height maps: wood and iron, brass and rope, riveted steel.  python3 tools/map_frames.py"""
import os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as gf, zoom
O = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../assets/ui/"); N = 1152; B = .115 * N      # B: width of the border
y, x = np.mgrid[0:N, 0:N].astype(np.float32); ex = np.minimum(x, N - 1 - x); ey = np.minimum(y, N - 1 - y); d = np.minimum(ex, ey)           # d: distance from the outer edge
side = ex < ey; run = np.where(side, y, x); t = d / B                                                                # run: along the beam, t: across it 0..1
rs = np.random.default_rng(5)
def noise(sy, sx, seed): r = np.random.default_rng(seed); a = r.random((int(N / sy) + 3, int(N / sx) + 3)).astype(np.float32); return zoom(a, (N / (a.shape[0] - 1) * 1.02, N / (a.shape[1] - 1) * 1.02), order=3)[:N, :N]
S = lambda a, b, v: (lambda q: q * q * (3 - 2 * q))(np.clip((v - a) / (b - a), 0, 1))
corner = lambda r, off: np.minimum.reduce([np.hypot(x - cx, y - cy) for cx in (off, N - 1 - off) for cy in (off, N - 1 - off)]) / r


def light(h, col, spec, gloss=24, k=1.0):
    gy, gx = np.gradient(h); n = np.dstack([-gx * k, -gy * k, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    L = np.array([-.5, -.62, .60]); L /= np.linalg.norm(L); l = np.clip((n * L).sum(2), 0, 1); H = L + np.array([0, 0, 1]); H /= np.linalg.norm(H); s = np.clip((n * H).sum(2), 0, 1) ** gloss
    ao = np.clip(1 - (gf(h, 9) - h) * .035, .45, 1.15); return (col * (.30 + .95 * l)[..., None] * ao[..., None] + (s * spec)[..., None] * 255).clip(0, 255)


def finish(name, rgb, a, inner):
    sh = np.clip(1 - (d - inner) / (.03 * N), 0, 1) ** 1.6 * .75 * (d >= inner)                                    # the frame throws a shadow on the map
    al = np.maximum(a, sh * (1 - a) + a); c = rgb * a[..., None] / np.maximum(al, 1e-3)[..., None]; q = np.dstack([c, al * 255]).clip(0, 255).astype(np.uint8)
    p = q.astype(np.float32); p[..., :3] *= p[..., 3:] / 255; p = np.dstack([np.asarray(Image.fromarray(p[..., i]).resize((512, 512), Image.LANCZOS)) for i in range(4)]); p[..., :3] /= np.maximum(p[..., 3:], 1) / 255
    Image.fromarray(p.clip(0, 255).astype(np.uint8)).save(O + f"map_{name}.png", optimize=True)


def grain(seed):
    a = noise(5, 150, seed); b = noise(150, 5, seed + 1); f = noise(2.2, 60, seed + 2); g = noise(60, 2.2, seed + 3); return np.where(side, b, a), np.where(side, g, f)


def studs(h, pts, r, up):
    m = np.zeros_like(h)
    for px, py in pts: q = np.hypot(x - px, y - py) / r; m = np.maximum(m, np.sqrt(np.clip(1 - q * q, 0, 1)))
    return h + m * up, m


def rizhon():
    g, f = grain(3); h = np.sqrt(np.clip(1 - (2 * t - 1) ** 2, 0, 1)) * 13 + 26 * S(0, .16, t) * S(1, .84, t); h += (g - .5) * 7 + (f - .5) * 3.5
    u = run / N * 28; tri = np.abs((u % 1) - .5) * 2; z = np.abs(t - (.36 + .28 * tri)); cut = S(.075, .03, z); dots = S(.10, .06, np.hypot(((u + .0) % 1 - .5) * .32, t - .30)) + S(.10, .06, np.hypot(((u + .5) % 1 - .5) * .32, t - .70)); h -= (cut * 9 + dots * 7)
    col = np.dstack([np.interp(g * .7 + f * .3, [.2, .5, .8], v) for v in ((74, 122, 158), (46, 82, 112), (28, 52, 74))]) * (1 - .62 * np.clip(cut + dots, 0, 1))[..., None]
    c = np.maximum(ex, ey) / B; plate = S(2.05, 1.98, c) * (d < B * 1.0) * (S(1.95, 1.9, c + .25 * np.abs(t - .5)) > .5); band = (np.abs(run - N / 2) < B * .34) * (d < B)
    iron = np.clip(gf(np.maximum(plate, band).astype(np.float32), 1.4), 0, 1); h = h * (1 - iron) + iron * (44 + 3 * noise(14, 14, 9) + 2 * noise(5, 5, 10)); pts = [(a, b) for a in (B * .30, B * .72, B * 1.5, N - B * .30, N - B * .72, N - B * 1.5) for b in (B * .5, N - B * .5)] + [(b, a) for a in (B * 1.5, N - B * 1.5) for b in (B * .5, N - B * .5)] + [(N / 2 + s, b) for s in (-B * .2, B * .2) for b in (B * .5, N - B * .5)] + [(b, N / 2 + s) for s in (-B * .2, B * .2) for b in (B * .5, N - B * .5)]
    h, m = studs(h, pts, B * .10, 17); steel = np.array([104, 108, 114]) * (.72 + .5 * noise(20, 20, 12))[..., None]; rust = S(.60, .8, noise(26, 26, 13)); steel = steel * (1 - rust[..., None] * .5) + np.array([128, 74, 44]) * rust[..., None] * .5
    col = col * (1 - iron[..., None]) + steel * iron[..., None]; a = (d < B * .985).astype(np.float32); finish("rizhon", light(gf(h, .9), col, .10 + .45 * iron, 26, .62), gf(a, .7), B * .97)


def amsterdam():
    g, f = grain(23); rope = np.abs(t - .5) < .27; q = (t - .5) / .27; tw = np.sin((run / N * 62 + q * .75) * 2 * np.pi); strand = np.sin((run / N * 62 + q * .75) * 2 * np.pi * 7) * .5
    h = np.where(rope, np.sqrt(np.clip(1 - q * q, 0, 1)) * 30 + 8 * np.abs(tw) ** .6 + strand * 1.3, 16 * S(0, .10, t) * S(1, .90, t) + 9 * S(.10, .02, np.abs(t - .11)) + 9 * S(.10, .02, np.abs(t - .89)))
    col = np.where(rope[..., None], np.array([172, 142, 96]) * (.62 + .38 * np.abs(tw) ** .5 + .10 * strand)[..., None], np.array([188, 140, 62]) * (.75 + .4 * noise(18, 18, 31))[..., None]); metal = (~rope).astype(np.float32)
    r = corner(B * .92, B * .62); disc = S(1.0, .97, r); hd = 46 + 9 * S(.10, .03, np.abs(r - .9)) + 7 * S(.08, .02, np.abs(r - .62)); near = np.minimum.reduce([np.where(np.hypot(x - cx, y - cy) < B, np.arctan2(y - cy, x - cx) + 10, 99) for cx in (B * .62, N - 1 - B * .62) for cy in (B * .62, N - 1 - B * .62)]) - 10
    star = S(.05, -.02, r - .56 * (1 - .72 * (1 - np.abs(np.cos(near * 2)) ** 9) )); hd = hd + star * 10
    h = h * (1 - disc) + hd * disc; col = col * (1 - disc[..., None]) + np.array([204, 156, 74]) * (.74 + .35 * noise(16, 16, 33))[..., None] * (1 - .35 * (1 - star) * (r < .58))[..., None] * disc[..., None]; metal = np.maximum(metal, disc)
    green = S(.58, .78, noise(24, 24, 37)) * metal; col = col * (1 - green[..., None] * .55) + np.array([84, 138, 118]) * green[..., None] * .55
    a = np.maximum((d < B * .985), r < 1).astype(np.float32); finish("amsterdam", light(gf(h, .9), col, .06 + .5 * metal, 22, .6), gf(a, .7), B * .97)


def bomboklat():
    h = 30 * S(0, .10, t) * S(1, .90, t) - 11 * S(.30, .26, np.abs(t - .5)) + 2.5 * noise(9, 9, 41) + 1.5 * noise(3, 3, 42); col = np.array([92, 92, 96]) * (.62 + .6 * noise(26, 26, 43))[..., None]; pipe = np.abs(t - .5) < .13; q = (t - .5) / .13; h = np.where(pipe, 20 + 26 * np.sqrt(np.clip(1 - q * q, 0, 1)) + 6 * (np.abs((run / N * 9) % 1 - .5) < .06), h); col = np.where(pipe[..., None], np.array([176, 100, 58]) * (.7 + .4 * noise(12, 12, 44))[..., None], col)
    pts = [(a, b) for a in np.linspace(B * 1.7, N - B * 1.7, 11) for b in (B * .14, B * .86, N - B * .14, N - B * .86)]; pts += [(b, a) for a, b in pts]; h, m = studs(h, pts, B * .065, 12); r = corner(B * .98, B * .66)
    near = np.minimum.reduce([np.where(np.hypot(x - cx, y - cy) < B * 1.2, np.arctan2(y - cy, x - cx) + 10, 99) for cx in (B * .66, N - 1 - B * .66) for cy in (B * .66, N - 1 - B * .66)]) - 10; edge = .86 + .13 * S(-.2, .2, np.sin(near * 14)); disc = S(.02, -.02, r - edge); hd = 48 + 7 * S(.10, .03, np.abs(r - .70)) - 16 * S(.03, -.03, r - .56) + 20 * S(.03, -.03, r - .26)
    h = h * (1 - disc) + hd * disc; col = col * (1 - disc[..., None]) + np.array([190, 142, 70]) * (.6 + .5 * noise(15, 15, 45))[..., None] * (1 - .55 * ((r < .56) & (r > .27)))[..., None] * disc[..., None]
    rust = S(.55, .8, noise(30, 30, 46)); col = col * (1 - rust[..., None] * .4) + np.array([120, 64, 36]) * rust[..., None] * .4; a = np.maximum((d < B * .985), disc > .5).astype(np.float32); finish("bomboklat", light(gf(h, .9), col, .4, 22, .6), gf(a, .7), B * .97)


if __name__ == "__main__":
    rizhon(); amsterdam(); bomboklat(); W = Image.new("RGB", (1560, 512), (150, 160, 170))
    for i, n in enumerate(("rizhon", "amsterdam", "bomboklat")): q = Image.open(O + f"map_{n}.png"); W.paste(q, (i * 522, 0), q)
    W.save("/tmp/look/fr.png")
