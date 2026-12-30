#!/usr/bin/env python3
"""Renders assets/ui/menu_mountains.jpg: a snowy range at dawn, ray-cast from a generated heightfield."""
import sys, numpy as np, cv2
OUT = sys.argv[1] if len(sys.argv) > 1 else "assets/ui"
rng = np.random.default_rng(11)
N = 2048

def pnoise(cells, seed):
    r = np.random.default_rng(seed)
    g = r.normal(size=(cells, cells)).astype(np.float32)
    g = np.pad(g, 3, mode="wrap")
    s = N / cells
    yy, xx = np.meshgrid(np.arange(N), np.arange(N), indexing="ij")
    out = cv2.remap(g, (xx / s + 3).astype(np.float32), (yy / s + 3).astype(np.float32), cv2.INTER_CUBIC)
    return out / (np.abs(out).max() + 1e-6) * 1.6

def ridged(base, octs, seed, gain=.5):
    out = np.zeros((N, N), np.float32); w = np.ones((N, N), np.float32); a = 1.0
    for o in range(octs):
        n = 1 - np.abs(pnoise(base * 2 ** o, seed + o)); n = np.clip(n, 0, 1) ** 2 * w
        out += n * a; w = np.clip(n * 1.8, 0, 1); a *= gain
    return out / 1.9

H = ridged(5, 8, 40, .5)
H = (H - H.min()) / (H.max() - H.min())
fine = pnoise(256, 5) * .5 + pnoise(512, 6) * .3
ridge2 = ridged(37, 5, 77, .55); ridge2 -= ridge2.mean()
# cheap thermal look: blend steep detail with a smoothed copy in the valleys
low = cv2.GaussianBlur(H, (0, 0), 9, borderType=cv2.BORDER_REFLECT)
H = np.where(H < .42, low * .75 + H * .25, H)
H = cv2.GaussianBlur(H, (0, 0), .8)

W_, H_ = 5120, 2880
CELL = 1.0
def samp(A, x, z):
    return cv2.remap(A, np.mod(x, N).astype(np.float32), np.mod(z, N).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)

STEPS = 2600
z = np.geomspace(60, 1750, STEPS).astype(np.float32)
u = np.linspace(-1, 1, W_, dtype=np.float32) * .62
camx, camz, camh = 905.0, 260.0, 62.0
def world_h(x, zz):
    d = zz - camz
    env = np.clip((d - 160) / 700, 0, 1) ** 1.15
    side = np.clip(np.sqrt((x - camx) ** 2 + 90 ** 2) / 460 - .2, 0, 1)
    env = env * (0.62 + .5 * side)
    h = samp(H, x, zz)
    return h * (26 + 300 * env) + samp(ridge2, x, zz) * 7 * env
hor = H_ * .60
f = W_ / (2 * .62)
Y = np.empty((STEPS, W_), np.float32)
for i in range(0, STEPS, 200):
    zz = z[i:i+200, None] * np.ones((1, W_), np.float32); xx = camx + zz * u[None]
    Y[i:i+200] = hor - (world_h(xx, zz + camz) - camh) / zz * f
cm = np.minimum.accumulate(Y, axis=0)
rows = np.arange(H_)
depth = np.full((H_, W_), np.inf, np.float32)
for c in range(W_):
    k = np.searchsorted(-cm[:, c], -rows.astype(np.float32), side="left")
    ok = k < STEPS
    kk = np.clip(k, 1, STEPS - 1)
    y0, y1 = cm[kk-1, c], cm[kk, c]
    t = np.clip((y0 - rows) / np.maximum(y0 - y1, 1e-4), 0, 1)
    depth[ok, c] = (z[kk-1] + (z[kk] - z[kk-1]) * t)[ok]
hit = np.isfinite(depth)
D = np.where(hit, depth, 1).astype(np.float32)
X = camx + D * u[None]; Z = D + camz
e = np.maximum(.8, D / 900)
hx = world_h(X + e, Z) - world_h(X - e, Z); hz = world_h(X, Z + e) - world_h(X, Z - e)
def det(dx, dz): return samp(ridge2, (X + dx) * 3.1 + h0_ * .9, (Z + dz) * 3.1 + h0_ * 1.7) + .5 * samp(fine, (X + dx) * 5.3 + h0_ * 2, (Z + dz) * 5.3)
h0_ = world_h(X, Z); steep = np.clip(np.hypot(hx, hz) / (2*e) - .55, 0, 1)
b0 = det(0, 0); hx = hx + (det(.35, 0) - b0) * steep * 2.6 * e; hz = hz + (det(0, .35) - b0) * steep * 2.6 * e
n = np.stack([-hx / (2*e), np.ones_like(hx), -hz / (2*e)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
L = np.array([.80, .34, -.20]); L /= np.linalg.norm(L)
# soft shadow march
h0 = world_h(X, Z); sh = np.ones_like(D)
for s in np.geomspace(3, 260, 26):
    hh = world_h(X + L[0]*s, Z + L[2]*s)
    sh = np.minimum(sh, np.clip(1 - (hh - (h0 + L[1]*s + 1)) / (s * .10 + 1), 0, 1))
dif = np.clip(n @ L.astype(np.float32), 0, 1) * sh
sky_l = n[..., 1] * .5 + .5
slope = n[..., 1]
snow = np.clip((slope + (b0 * .30) - .52) / .13, 0, 1)
rockc = np.array([.17, .18, .22]) ; snowc = np.array([.80, .85, .93])
strata = (b0 * .5 + 1)[..., None]
alb = rockc * strata * (1 - snow[..., None]) + snowc * snow[..., None]
sun = np.array([1.22, .84, .72]); amb = np.array([.17, .27, .47])
col = alb * (dif[..., None] * sun + sky_l[..., None] ** 1.5 * amb * .95)
# sky
vy = (np.arange(H_) / hor)[:, None] * np.ones((1, W_)); ux = np.linspace(0, 1, W_)[None]
t = np.clip(vy, 0, 1)
def lerp(a, b, t): return np.array(a) * (1 - t[..., None]) + np.array(b) * t[..., None]
sky = lerp([.030, .055, .125], [.13, .20, .36], np.clip(t / .55, 0, 1))
sky = sky * (1 - np.clip((t - .45) / .55, 0, 1)[..., None]) + np.array([.62, .46, .44]) * np.clip((t - .45) / .55, 0, 1)[..., None]
glow = np.exp(-((ux - .86) / .33) ** 2 - ((t - 1.0) / .42) ** 2)
sky = sky + glow[..., None] * np.array([.42, .20, .07])
st = np.random.default_rng(3); sy = st.integers(0, int(hor * .55), 520); sx = st.integers(0, W_, 520); sb = st.random(520) ** 4
stars = np.zeros((H_, W_), np.float32); stars[sy, sx] = sb * 14 + .8
stars = cv2.GaussianBlur(stars, (0, 0), 1.5)
sky += (stars * np.clip(1 - t * 1.7, 0, 1))[..., None] * np.array([.8, .9, 1.0])
# clouds: stretched periodic noise
yy, xx = np.meshgrid(np.arange(H_), np.arange(W_), indexing="ij")
cl = sum(samp(pnoise(c, 90 + i), xx * .17 + 60 * samp(pnoise(6, 70), xx*.1, yy*.3), yy * .95) * a for i, (c, a) in enumerate(((6, .55), (13, .3), (28, .18), (60, .09), (130, .05))))
cl = np.clip(cl * 1.25 + .05, 0, 1) ** 1.3 * np.clip((t - .12) / .5, 0, 1) * .75
lit = np.clip(.35 + glow * .9 + (t - .5) * .5, 0, 1)
ccol = lerp([.12, .17, .29], [.95, .62, .50], lit)
sky = sky * (1 - cl[..., None]) + ccol * cl[..., None]
# aerial perspective, denser in the valleys
fogc = lerp([.20, .27, .43], [.70, .52, .50], np.clip(ux * 1.1 - .25, 0, 1) * np.ones_like(t))
hrel = np.clip(h0 / 150, 0, 1)
fog = 1 - np.exp(-np.maximum(D - 120, 0) / (1100 + 1900 * hrel))
col = col * (1 - fog[..., None]) + fogc * fog[..., None]
mist = np.clip(1 - h0 / 46, 0, 1) * np.clip((D - 250) / 500, 0, 1) * .55
col = col * (1 - mist[..., None]) + fogc * 1.05 * mist[..., None]
img = np.where(hit[..., None], col, sky).astype(np.float32)
img = cv2.resize(img, (2560, 1440), interpolation=cv2.INTER_AREA)
dep = cv2.resize(D * hit, (2560, 1440), interpolation=cv2.INTER_NEAREST)

# pines in the foreground (drawn at 2x, then reduced)
S = 2
layer = np.zeros((1440*S, 2560*S, 4), np.float32)
def pine(cx, base, h, tint, r):
    x0, x1 = int(cx - h*.3), int(cx + h*.3); y0 = int(base - h)
    tiers = int(9 + h / 60)
    for k in range(tiers * 3):
        q = k / (tiers * 3)
        yt = y0 + h * .94 * q; w = h * (.02 + .21 * q ** .85) * r.uniform(.72, 1.1)
        side = -1 if k % 2 else 1
        for sd in (side, -side):
            ww = w * r.uniform(.7, 1.05); drop = ww * r.uniform(.38, .62)
            p = np.array([[cx, yt - h*.035], [cx + sd*ww*.55, yt + drop*.45], [cx + sd*ww, yt + drop], [cx + sd*ww*.62, yt + drop*.95], [cx + sd*ww*.4, yt + drop*1.25], [cx, yt + drop*.8]])
            c = tint * r.uniform(.75, 1.15)
            cv2.fillPoly(layer, [p.astype(np.int32)], (*c, 1), cv2.LINE_AA)
            p2 = np.array([[cx + sd*ww*.1, yt - h*.006], [cx + sd*ww*.55, yt + drop*.42], [cx + sd*ww*.98, yt + drop*.97], [cx + sd*ww*.5, yt + drop*.62], [cx + sd*ww*.15, yt + drop*.35]])
            lit_ = (.34 if sd < 0 else .62) * r.uniform(.8, 1.1)
            sc = np.array([.60, .68, .84]) * lit_ if sd < 0 else np.array([.78, .80, .92]) * lit_
            if r.random() < .8: cv2.fillPoly(layer, [p2.astype(np.int32)], (*(sc * (tint.mean() * 5 + .45)), 1), cv2.LINE_AA)
r = np.random.default_rng(8)
xs = np.arange(2560 * S)
def ground(base, amp, seed):
    q = np.random.default_rng(seed); ph = q.random(6) * 6.3
    return base*S + amp*S * sum(np.sin(xs / (2560*S) * 6.28 * (k + .6) + ph[k]) / (k + 1) for k in range(6))
for base, amp, tint, hs, cnt, gc in ((1262, 26, np.array([.075, .11, .185]), (90, 170), 150, (.30, .37, .53)), (1392, 22, np.array([.035, .055, .10]), (190, 420), 74, (.20, .26, .40))):
    g = ground(base, amp, int(base))
    pts = [(r.uniform(0, 2560*S), r.uniform(*hs)) for _ in range(cnt)]
    keep = []
    for x, h in pts:
        c = abs(x / (2560*S) - .5) * 2
        if r.random() < .25 + c: keep.append((x, h * S * (.55 + .55 * c)))
    for x, h in sorted(keep, key=lambda p: p[1]): pine(x, g[int(min(x, 2560*S-1))] + 14*S, h, tint, r)
    poly = np.concatenate([np.stack([xs[::8], g[::8]], 1), [[2560*S, 1440*S], [0, 1440*S]]]).astype(np.int32)
    cv2.fillPoly(layer, [poly], (*gc, 1), cv2.LINE_AA)
layer = cv2.resize(layer, (2560, 1440), interpolation=cv2.INTER_AREA)
gy = np.linspace(0, 1, 1440)[:, None, None]
grain = cv2.resize(pnoise(200, 33)[:1440, :], (2560, 1440))[..., None]
lc = layer[..., :3] * (1 + grain * .10) 
a = np.clip(layer[..., 3:], 0, 1)
img = img * (1 - a) + lc[..., :3] * np.where(a > 0, 1, 0)
# painterly pass: small anisotropic smoothing, then grade
im8 = np.clip(img, 0, 1) ** (1 / 1.55)
b = cv2.bilateralFilter(im8.astype(np.float32), 7, .09, 3)
im8 = b * .75 + im8 * .25
im8 += (im8 - cv2.GaussianBlur(im8, (0, 0), 1.6)) * .35
xx = np.linspace(-1, 1, 2560)[None]; yy = np.linspace(-1, 1, 1440)[:, None]
vig = 1 - .30 * np.clip(xx**2 * .55 + yy**2 * .6, 0, 1)
im8 = np.clip(im8 * vig[..., None] + rng.normal(0, .006, im8.shape), 0, 1)
cv2.imwrite(f"{OUT}/menu_mountains.jpg", (im8[..., ::-1] * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 90])
