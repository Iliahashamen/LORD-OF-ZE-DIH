"""Bakes fx/atlas.png (1024x1536): all battle effect sprites, generated from noise. Run: python3 bake_atlas.py <out.png>"""
import sys
import numpy as np
from PIL import Image

rng = np.random.default_rng(11)
A = np.zeros((1536, 1024, 4))


def noise(w, h, cell, wrap_y=False, r=rng):
    gw, gh = int(np.ceil(w / cell)) + 3, int(np.ceil(h / cell)) + (0 if wrap_y else 3)
    g = r.random((gh, gw))
    y, x = np.mgrid[0:h, 0:w] / cell
    xi, yi = x.astype(int), y.astype(int)
    fx, fy = x - xi, y - yi
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    y1 = (yi + 1) % gh if wrap_y else yi + 1
    yi = yi % gh
    return (g[yi, xi] * (1 - fx) + g[yi, xi + 1] * fx) * (1 - fy) + (g[y1, xi] * (1 - fx) + g[y1, xi + 1] * fx) * fy


def fbm(w, h, cell, o=4, wrap_y=False):
    s, a, t = 0, 1.0, 0
    for _ in range(o):
        s = s + a * noise(w, h, cell, wrap_y); t += a; a *= .5; cell /= 2
    return s / t


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def ramp(t, stops):
    p = [s[0] for s in stops]
    return np.stack([np.interp(t, p, [s[1][i] for s in stops]) for i in range(3)], -1) / 255


def put(x, y, rgb, a):
    h, w = a.shape
    A[y:y + h, x:x + w, :3] = rgb
    A[y:y + h, x:x + w, 3] = np.clip(a, 0, 1)


def light(hgt, k):
    gy, gx = np.gradient(hgt)
    return np.clip(.5 + k * (gx * .6 + gy * 1.0), 0, 1)


def polar(n):
    y, x = np.mgrid[0:n, 0:n] * 2.0 / (n - 1) - 1
    return x, y, np.hypot(x, y)


# Smoke puffs: 4 x 192, white-grey, lit from the top left, so that the tint decides the material.
for i in range(4):
    x, y, r = polar(192)
    n = .8 * fbm(192, 192, 60, 3) + .2 * fbm(192, 192, 26, 4)
    body = 1 - r * 1.12 + (n - .5) * 1.15
    a = ss(.02, .55, body) * (1 - ss(.82, .98, r))
    l = light(body * .6, 11)
    put(i * 192, 0, np.repeat((.58 + .42 * l)[..., None], 3, 2), a * .9)

# Scorch: 256 x 192
y, x = np.mgrid[0:192, 0:256]
r = np.hypot((x - 128) / 122, (y - 96) / 90)
n = fbm(256, 192, 40, 5)
a = ss(0, .6, 1 - r + (n - .5) * .9) * (1 - ss(.85, 1, r)) * (.55 + .45 * fbm(256, 192, 12, 3))
put(768, 0, ramp(n, [(0, (20, 17, 15)), (1, (52, 44, 38))]), a * .85)

# Flames: 20 looping frames of 96 x 128, two rows of ten, base at the bottom.
W, H = 96, 128
P = 128                                   # vertical period of the scrolling noise
n1, n2 = fbm(W + 8, P, 32, 3, True), fbm(W + 8, P, 16, 3, True)
y, x = np.mgrid[0:H, 0:W]
u, v = (x / (W - 1) - .5) * 2, 1 - y / (H - 1)     # v: 0 base, 1 top
for f in range(20):
    s = f / 20 * P
    a1 = n1[(y + s).astype(int) % P, x]
    a2 = n2[(y + s * 2).astype(int) % P, x + 4]
    uu = u + (a1 - .5) * 1.1 * v
    width = .70 * (.55 + .45 * ss(0, .22, v)) * np.sqrt(np.clip(v * 14, 0, 1)) * (1 - v) ** .62 + .02
    d = 1 - np.abs(uu) / width + (a2 - .5) * 1.5 * (v + .15) + (a1 - .5) * .9 * v
    heat = np.clip(d, 0, 1.3) * (1 - .55 * v)
    al = ss(0, .30, d) * ss(0, .20, v + (a2 - .5) * .16) * (1 - ss(.80, .99, v)) * (1 - ss(.9, 1., np.abs(u)))
    c = ramp(heat, [(0, (120, 28, 8)), (.22, (206, 66, 12)), (.48, (246, 134, 26)), (.78, (255, 206, 92)), (1.1, (255, 244, 196))])
    put(f % 10 * 96, 192 + f // 10 * 128, c, al * .96)

# Explosion: 18 frames of 160, six per row: white-hot ball, fire, rolling smoke, gone.
x, y, r = polar(160)
big, fine = fbm(160, 160, 46, 5), fbm(160, 160, 20, 4)
for f in range(18):
    t = f / 17
    R = .34 + .60 * (1 - (1 - t) ** 3.2)
    # the noise is pulled outwards with the ball, so that it billows and does not flicker
    k = .55 + .45 * R / .94
    ix = np.clip(((x / k * .5 + .5) * 159), 0, 159).astype(int)
    iy = np.clip(((y / k * .5 + .5) * 159 + t * 14), 0, 159).astype(int)
    N, F = big[iy, ix], fine[iy, ix]
    d = 1 - r / R + (N - .5) * 1.25
    al = ss(0, .28, d - .85 * max(0, t - .45) * (.6 + 1.1 * F)) * (1 - ss(.88, .99, r)) * (1 - ss(.72, 1, t) * .95)
    heat = np.clip(1.25 - 2.5 * t + (d - .5) * .55 + (F - .5) * 1.1, 0, 1.2)
    fire = ramp(heat, [(0, (62, 54, 48)), (.14, (92, 48, 30)), (.32, (196, 66, 16)), (.55, (244, 140, 34)), (.8, (255, 214, 110)), (1.1, (255, 250, 226))])
    l = light(np.clip(d, 0, 1), 7)[..., None]
    put(f % 6 * 160, 448 + f // 6 * 160, np.clip(fire * (.62 + .7 * l * (1 - .5 * np.clip(heat, 0, 1)[..., None]) + .25 * np.clip(heat, 0, 1)[..., None]), 0, 1), al)

# Small items, 64 px cells at y 928: glow, spark, mote, then 8 debris chunks (stone 0-3, wood 4-7)
x, y, r = polar(64)
put(0, 928, np.ones((64, 64, 3)), np.clip(1 - r, 0, 1) ** 2.2)
sx = np.exp(-(y * 7) ** 2) * np.clip(1 - np.abs(x), 0, 1) ** .8
put(64, 928, np.ones((64, 64, 3)), np.clip(sx * 1.5, 0, 1))
put(128, 928, np.ones((64, 64, 3)), np.clip(1 - ss(.12, .42, r) + .35 * np.clip(1 - r, 0, 1) ** 2, 0, 1) * (1 - ss(.85, 1, r)))
for i in range(8):
    wood = i >= 4
    m = 7 if not wood else 4
    ang = (np.arange(m) + rng.random(m) * .8) * 6.283 / m if not wood else np.array([.18, 2.9, 3.4, 6.05]) + rng.random(4) * .12
    rad = (.55 + .33 * rng.random(m)) if not wood else np.full(4, .85)
    px, py = np.cos(ang) * rad, np.sin(ang) * rad * (1 if not wood else 1.0)
    d = np.full((64, 64), 9.)
    for q in range(m):
        ax, ay, bx, by = px[q], py[q], px[(q + 1) % m], py[(q + 1) % m]
        L = np.hypot(bx - ax, by - ay) + 1e-6
        d = np.minimum(d, ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / L)
    a = ss(-.03, .05, d)
    tex = fbm(64, 64, 14, 4) if not wood else np.repeat(noise(64, 64, 3)[:, :1], 64, 1) * .7 + .3 * noise(64, 64, 9)
    sh = np.clip(.55 - y * .35 - x * .15 + (tex - .5) * .8, 0, 1) * (.6 + .4 * ss(0, .2, d))
    c = ramp(sh, [(0, (44, 42, 42)), (1, (158, 154, 148))] if not wood else [(0, (38, 27, 20)), (1, (136, 102, 70))])
    put(192 + i * 64, 928, c, a)
# Hard white star for fireworks
put(704, 928, np.ones((64, 64, 3)), np.clip(np.exp(-(r * 3.4) ** 2) * 1.5, 0, 1))

# Ring 480 at y 1000 (drawn flattened on the ground), light shaft 128 x 480
x, y, r = polar(480)
g = np.exp(-((r - .88) / .022) ** 2) + .42 * np.exp(-np.clip(.88 - r, 0, 9) / .13) * (r < .88) + .5 * np.exp(-((r - .88) / .05) ** 2)
g *= .8 + .4 * fbm(480, 480, 40, 3)
put(0, 1000, np.ones((480, 480, 3)), np.clip(g, 0, 1) * (1 - ss(.95, 1, r)))
y, x = np.mgrid[0:480, 0:128]
u, v = x / 63.5 - 1, y / 479
put(490, 1000, np.ones((480, 128, 3)), np.exp(-(u * 2.6) ** 2) * v ** 1.6 * (1 - ss(.93, 1, v)) * (1 - ss(.8, 1, abs(u))))
# Large soft disc 256 for shadows, dusk and light pools
x, y, r = polar(256)
put(640, 1000, np.ones((256, 256, 3)), (1 - ss(0, 1, r)) ** 1.1)

Image.fromarray((np.clip(A, 0, 1) * 255).astype(np.uint8)).save(sys.argv[1], optimize=True)
