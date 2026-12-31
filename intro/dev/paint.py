"""Small numpy toolkit for the intro panels: height field landscapes, SDF props, sprite staging, brush filter."""
import glob, json, os
import numpy as np
from PIL import Image

W, H = 1600, 900
U = '/home/user/handoff/handoff/assets/units/'
HB = '/home/user/handoff/handoff/assets/buildings/reiner_ready/'
GB = '/home/user/lozd/tools/src/buildings/'
C = lambda *a: np.array(a, float) / 255


def noise(w, h, cell, seed):
    r = np.random.default_rng(seed)
    gw, gh = int(np.ceil(w / cell)) + 3, int(np.ceil(h / cell)) + 3
    g = r.random((gh, gw)).astype(np.float32)
    x = np.arange(w) / cell; y = np.arange(h) / cell
    xi, yi = x.astype(int), y.astype(int)
    fx, fy = x - xi, y - yi
    fx = (fx ** 3 * (fx * (fx * 6 - 15) + 10))[None]; fy = (fy ** 3 * (fy * (fy * 6 - 15) + 10))[:, None]
    a = g[yi][:, xi]; b = g[yi][:, xi + 1]; c = g[yi + 1][:, xi]; d = g[yi + 1][:, xi + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def fbm(w, h, cell, seed, o=6, ridged=False, gain=.5):
    s, a, t, prev = 0, 1., 0, 1.
    for i in range(o):
        n = noise(w, h, max(cell, 1.3), seed + i * 17)
        if ridged:
            n = (1 - np.abs(n * 2 - 1)) ** 2 * prev; prev = np.clip(n * 1.6, 0, 1)
        s = s + a * n; t += a; a *= gain; cell /= 2.03
    return s / t


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def bil(g, x, y):
    n, m = g.shape[:2]
    x = np.clip(x, 0, m - 1.01); y = np.clip(y, 0, n - 1.01)
    xi, yi = x.astype(int), y.astype(int); fx, fy = x - xi, y - yi
    if g.ndim == 3: fx, fy = fx[..., None], fy[..., None]
    return (g[yi, xi] * (1 - fx) + g[yi, xi + 1] * fx) * (1 - fy) + (g[yi + 1, xi] * (1 - fx) + g[yi + 1, xi + 1] * fx) * fy


def box1(a, r):
    """Box blur of radius r (may be fractional) along both axes, edges repeated."""
    a = a.astype(np.float32); k = int(r); f = r - k; p = k + 2
    for ax in (0, 1):
        q = np.concatenate([np.repeat(a.take([0], ax), p, ax), a, np.repeat(a.take([-1], ax), p, ax)], ax).astype(np.float64); n = a.shape[ax]
        c = np.concatenate([np.zeros_like(q.take([0], ax)), np.cumsum(q, ax)], ax); T = lambda o: c.take(np.arange(p + o, p + o + n), ax)
        s = T(k + 1) - T(-k)
        if f: s = s + f * (T(k + 2) - T(k + 1) + T(-k) - T(-k - 1))
        a = (s / (2 * r + 1)).astype(np.float32)
    return a


def blur(a, r):
    return box1(box1(a, r), r)


class Land:
    """Height grid h (N x N), one unit per cell; camera looks towards +y of the grid."""
    def __init__(s, h, cam, hor, f, sun, w=W, hh=H, near=6, far=None):
        s.h, s.cam, s.hor, s.f, s.w, s.hh = h.astype(np.float32), cam, hor, f, w, hh
        N = h.shape[0]; far = far or N - cam[1] - 2
        s.z = near * (far / near) ** np.linspace(0, 1, 1100)
        sx, sy, sz = np.array(sun, float) / np.linalg.norm(sun); s.sun = (sx, sy, sz)
        gy, gx = np.gradient(s.h); nl = np.sqrt(gx ** 2 + gy ** 2 + 1)
        s.lam = np.clip((-gx * sx - gy * sy + sz) / nl, 0, 1); s.slope = 1 - 1 / nl
        lit = np.ones_like(s.h); step = max(abs(sx), abs(sy)) + 1e-6
        for k in range(1, 90):
            d = k * (1 + k * .04); dx, dy = int(round(sx / step * d)), int(round(sy / step * d))
            o = np.roll(np.roll(s.h, -dx, 1), -dy, 0); lit = np.minimum(lit, 1 - np.clip((o - s.h - d / step * sz) / 2.5, 0, 1))
        s.lit = blur(lit, 1); s.ao = np.clip(1 + (s.h - blur(s.h, 9)) * .05, .45, 1.25)

    def trace(s):
        X = s.cam[0] + (np.arange(s.w) - s.w / 2)[None] / s.f * s.z[:, None]; Y = np.repeat((s.cam[1] + s.z)[:, None], s.w, 1)
        p = (bil(s.h, X, Y) - s.cam[2]) * s.f / s.z[:, None]
        m = np.maximum.accumulate(p, 0); up = s.hor - np.arange(s.hh)
        K = np.zeros((s.hh, s.w)); miss = np.zeros((s.hh, s.w), bool)
        for x in range(s.w):
            k = np.searchsorted(m[:, x], up); miss[:, x] = k >= len(s.z); k = np.clip(k, 1, len(s.z) - 1)
            a, b = p[k - 1, x], p[k, x]; K[:, x] = k - 1 + np.clip((up - a) / np.where(abs(b - a) < 1e-6, 1, b - a), 0, 1)
        s.miss = miss; s.D = np.interp(K, np.arange(len(s.z)), s.z)
        s.X = s.cam[0] + (np.arange(s.w) - s.w / 2)[None] / s.f * s.D; s.Y = s.cam[1] + s.D
        return s

    def at(s, g): return bil(g, s.X, s.Y)

    def proj(s, x, y, dh=0):
        z = y - s.cam[1]; h = float(bil(s.h, np.array([float(x)]), np.array([float(y)]))[0]) + dh
        return s.w / 2 + (x - s.cam[0]) / z * s.f, s.hor - (h - s.cam[2]) / z * s.f, s.f / z, z


def sky(top, mid, low, hor, seed, cloud, sun=None, amt=.6, w=W, h=H, stretch=3.2, cell=150):
    v = np.clip(np.arange(h) / hor, 0, 1.15)[:, None, None]
    c = np.where(v < .55, top + (mid - top) * ss(0, .55, v), mid + (low - mid) * ss(.55, 1, v)) * np.ones((1, w, 1))
    # perspective: clouds are flatter and denser towards the horizon
    yy = np.arange(h)[:, None] * np.ones((1, w)); d = 1 / np.clip(1.12 - yy / hor, .1, 2)
    n = fbm(2600, 1700, cell * 1.6, seed, 7)
    n = bil(n, 1300 + (np.arange(w)[None] - w / 2) * d / stretch * 2.2, d * 230 + 20)
    n2 = bil(fbm(w, h * 2, cell, seed + 5, 6), np.arange(w)[None] * np.ones((h, 1)), yy * stretch * .6)
    n = .6 * n + .4 * n2; a = ss(.47, .64, n) * amt * ss(1.12, .8, yy / hor)
    g = np.gradient(blur(n, 4), axis=0) * 34
    lit = np.clip(.55 + g, 0, 1)[..., None]
    cl = cloud[0] * (1 - lit) + cloud[1] * lit
    c = c * (1 - a[..., None]) + cl * a[..., None]
    if sun is not None:
        sx, sy, sc, r = sun; dd = np.hypot(np.arange(w)[None] - sx, (np.arange(h)[:, None] - sy) * 1.15)
        c = c + sc * (np.exp(-(dd / r) ** 1.0) * .75 + np.exp(-(dd / (r * .13)) ** 2) * .9)[..., None]
    return np.clip(c, 0, 1.3)


def over(b, rgb, a):
    a = np.clip(a, 0, 1); a = a[..., None] if a.ndim == 2 else a
    return b * (1 - a) + rgb * a


# --- sprites -------------------------------------------------------------------------------------
_c = {}


def unit(d, anim, frame=0, sheet=None):
    p = sorted(q for q in glob.glob(U + d + '/*.png') if (sheet or '') in q)[0]
    if p not in _c: _c[p] = (Image.open(p).convert('RGBA'), json.load(open(p[:-3] + 'json'))['animations'])
    im, a = _c[p]; q = anim.split('_')[-1]
    anim = next((b for b in (anim, 'look_' + q, 'axestan_spricht_' + q, 'stan_strickt_' + q, 'walk_' + q) if b in a), anim); f = a[anim]['frames']; f = f[frame % len(f)]
    return strip(im.crop((f['x'], f['y'], f['x'] + f['w'], f['y'] + f['h'])))


def strip(im):
    """Removes the baked contact shadow (one flat, very common dark colour), then crops."""
    a = np.asarray(im).copy(); k = a[..., 3] > 0; q = a[..., :3].astype(int); key = q[..., 0] * 65536 + q[..., 1] * 256 + q[..., 2]
    v, n = np.unique(key[k], return_counts=True)
    for t in np.argsort(-n)[:3]:
        c = np.array([v[t] >> 16, v[t] >> 8 & 255, v[t] & 255])
        if n[t] > k.sum() * .05 and c.max() < 80: a[(np.abs(q - c).max(-1) < 2), 3] = 0
    out = Image.fromarray(a); return out.crop(out.getbbox())


def pic(p, noshadow=True):
    im = Image.open(p).convert('RGBA'); return strip(im) if noshadow else im.crop(im.getbbox())


def decor(k):
    d = '/home/user/lozd/tools/src/terrain/decor'; x, y, w, h = json.load(open(d + '.json'))[k]['rect']
    a = np.asarray(Image.open(d + '.png').convert('RGBA').crop((x, y, x + w, y + h))).copy(); a[..., 3] = np.where(a[..., 3] > 170, a[..., 3], 0)
    im = Image.fromarray(a); return im.crop(im.getbbox())


def thaw(im, roof):
    """Snow on the roofs back to tiles."""
    a = np.asarray(im).copy(); q = a[..., :3].astype(float); m = (q.min(-1) > 135) & (q.max(-1) - q.min(-1) < 42); a[m, :3] = q[m] * np.array(roof)
    return Image.fromarray(a)


def hue(im, frm, to, tol=.09, sat=1., val=1.):
    a = np.asarray(im.convert('RGB').convert('HSV')).astype(float) / 255; d = np.abs((a[..., 0] - frm + .5) % 1 - .5)
    m = (d < tol) & (a[..., 1] > .4); a[..., 0] = np.where(m, to, a[..., 0]); a[..., 1] = np.where(m, a[..., 1] * sat, a[..., 1]); a[..., 2] = np.where(m, a[..., 2] * val, a[..., 2])
    o = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), 'HSV').convert('RGB'); o.putalpha(im.getchannel('A')); return o


_big = {}


def enlarge(im):
    """4x with Real-ESRGAN (weights: env ESRGAN), colour bled past the outline first so no dark rim appears."""
    import importlib.util
    k = im.tobytes()
    if k in _big: return _big[k]
    if 'mod' not in _big:
        sp = importlib.util.spec_from_file_location('gp', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../ui/dev/gen_portraits.py')); m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m)
        _big['mod'] = m; _big['P'] = m.load(os.environ['ESRGAN'])
    m, P = _big['mod'], _big['P']; q = np.pad(np.asarray(im).astype(np.float32) / 255, ((6, 6), (6, 6), (0, 0))); al = (q[..., 3] > .5).astype(np.float32); c = q[..., :3] * al[..., None]; w = al.copy()
    for _ in range(8):
        n = np.zeros_like(w); d = np.zeros_like(c)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)): n += np.roll(w, (dy, dx), (0, 1)); d += np.roll(c, (dy, dx), (0, 1))
        f = (w == 0) & (n > 0); c[f] = d[f] / n[f][:, None]; w[f] = 1
    c[w == 0] = .4; from scipy.ndimage import gaussian_filter as gf
    rgb = m.up(np.dstack([gf(c[..., i], .45) for i in range(3)]), P); rgb = np.dstack([gf(rgb[..., i], 1.3) for i in range(3)])
    a = ss(.27, .60, gf(np.repeat(np.repeat(al, 4, 0), 4, 1), 3.1))      # round outline instead of pixel steps
    o = np.dstack([rgb, a])[24:-24, 24:-24]; r = Image.fromarray((np.clip(o, 0, 1) * 255).astype(np.uint8)); _big[k] = r; return r


def stage(B, im, x, y, height, light, amb, side=0., haze=None, hz=0., sat=.72, rim=None, shadow=(.8, .10, .5), flip=False, lift=1., A=None, base=0.):
    """Puts a sprite with its feet at (x, y). light/amb: colours. side -1..1: where the light comes from. A: alpha of the layer."""
    if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    s = height / im.height; w, h = max(2, int(im.width * s)), max(2, int(height)); pad = 6
    if s > 1.5: im = enlarge(im)
    pm = np.asarray(im).astype(np.float32) / 255; pm = np.dstack([pm[..., :3] * pm[..., 3:], pm[..., 3]])
    q = np.dstack([np.asarray(Image.fromarray(pm[..., i]).resize((w, h), Image.LANCZOS if h < im.height else Image.BICUBIC)) for i in range(4)])
    q = np.pad(q, ((pad, pad), (pad, pad), (0, 0))); a = np.clip(q[..., 3], 0, 1); c = np.clip(q[..., :3] / np.clip(a, .02, 1)[..., None], 0, 1)
    g = c.mean(-1, keepdims=True); c = g + (c - g) * sat
    u = np.linspace(-1, 1, a.shape[1])[None]; v = np.linspace(0, 1, a.shape[0])[:, None]
    k = np.clip(.62 + .38 * u * side * 1.3 + .12 * (1 - v), 0, 1.3) * (1 - base * ss(.45, 1, v))
    c = c * (amb + (light - amb) * k[..., None]) * lift * 1.25
    if rim is not None:
        e = np.clip(a - np.roll(a, int(np.sign(side) * -max(1, h // 70)) , 1) * 1., 0, 1) if side else np.clip(a - np.roll(a, max(1, h // 70), 0), 0, 1)
        c = c + rim * blur(e, max(1, h // 160))[..., None] * 1.1
    if haze is not None: c = c * (1 - hz) + haze * hz
    X, Y = int(x - a.shape[1] / 2), int(y - a.shape[0] + pad); BH, BW = B.shape[:2]
    if shadow:
        st, dirx, sq = shadow; sh = np.zeros((BH, BW), np.float32); yy, xx = np.mgrid[0:int(h * sq * .8) + 3, 0:a.shape[1]]
        hh = yy / (sq * .8); src = (a.shape[0] - 1 - pad - hh).astype(int); ok = src >= 0; sv = np.where(ok, a[np.clip(src, 0, None), xx], 0) * np.exp(-hh / h * 1.1)
        px = (X + xx + dirx * hh * 4).astype(int); py = (y - yy * (1 if st > 0 else -1)).astype(int) - 1; m = (px >= 0) & (px < BW) & (py >= 0) & (py < BH)
        np.maximum.at(sh, (py[m], px[m]), sv[m]); cy, cx = np.mgrid[0:BH, 0:BW] if h > 40 else (None, None)
        if cy is not None: sh = np.maximum(sh, np.exp(-((cx - x) / (w * .42)) ** 2 - ((cy - y + 2) / (h * .055)) ** 2) * .9)
        sh = blur(sh, max(1, int(h / 90))) * abs(st) * (1 - hz); B[:] = B * (1 - sh[..., None]) + B * sh[..., None] * .22
        if A is not None: A[:] = np.maximum(A, sh * .0)
    x0, y0, x1, y1 = max(X, 0), max(Y, 0), min(X + a.shape[1], BW), min(Y + a.shape[0], BH)
    if x1 <= x0 or y1 <= y0: return
    al = a[y0 - Y:y1 - Y, x0 - X:x1 - X]; B[y0:y1, x0:x1] = over(B[y0:y1, x0:x1], c[y0 - Y:y1 - Y, x0 - X:x1 - X], al)
    if A is not None: A[y0:y1, x0:x1] = np.maximum(A[y0:y1, x0:x1], al)


# --- SDF props -----------------------------------------------------------------------------------
def box(p, c, b, r=.0):
    q = np.abs(p - np.array(c)) - np.array(b) + r; return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r


def cyl(p, c, r, h):
    d = np.stack([np.hypot(p[..., 0] - c[0], p[..., 2] - c[2]) - r, np.abs(p[..., 1] - c[1]) - h], -1)
    return np.minimum(d.max(-1), 0) + np.linalg.norm(np.maximum(d, 0), axis=-1)


def sdf_render(scene, eye, target, fov, sun, sunc, amb, points=(), w=W, h=H, steps=110, far=60, tex=None):
    """scene(p) -> (distance, material index). tex(p, n, mat) -> albedo. Returns rgb, mask, depth, project(p)."""
    eye, target = np.array(eye, float), np.array(target, float); fw = target - eye; fw /= np.linalg.norm(fw)
    rt = np.cross(fw, [0, 1, 0]); rt /= np.linalg.norm(rt); up = np.cross(rt, fw); F = w / 2 / np.tan(fov / 2)
    x, y = np.meshgrid(np.arange(w) - w / 2, h / 2 - np.arange(h)); d = fw + (x / F)[..., None] * rt + (y / F)[..., None] * up; d /= np.linalg.norm(d, axis=-1, keepdims=True); d = d.reshape(-1, 3)
    t = np.full(len(d), .05); act = np.arange(len(d)); hit = np.zeros(len(d), bool)
    for _ in range(steps):
        if not len(act): break
        dd = scene(eye + d[act] * t[act, None])[0]; t[act] += dd * .92; hh = dd < .0012 * t[act]; hit[act[hh]] = True; act = act[~hh & (t[act] < far)]
    i = np.nonzero(hit)[0]; p = eye + d[i] * t[i, None]; e = .004
    n = np.stack([scene(p + np.eye(3)[k] * e)[0] - scene(p - np.eye(3)[k] * e)[0] for k in range(3)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9
    _, m = scene(p); al = tex(p, n, m)

    def shade(L, mx):
        s = np.ones(len(p)); q = np.full(len(p), .04)
        for _ in range(26):
            dd = scene(p + n * .01 + L * q[:, None])[0]; s = np.minimum(s, np.clip(9 * dd / q + .1, 0, 1)); q += np.clip(dd, .03, .6)
            s = np.where(q > mx, s, s); 
        return s
    ao = np.clip(sum(scene(p + n * k)[0] / k for k in (.06, .2, .55)) / 3, 0, 1) ** 1.2
    L = np.array(sun, float); L /= np.linalg.norm(L)
    col = al * (np.array(amb) * (.55 + .45 * n[:, 1:2]) * ao[:, None] + np.array(sunc) * (np.clip(n @ L, 0, 1) * shade(L, 20))[:, None])
    for pos, c, r in points:
        v = np.array(pos) - p; dl = np.linalg.norm(v, axis=-1, keepdims=True); v /= dl; col += al * np.array(c) * (np.clip((n * v).sum(-1, keepdims=True) * .8 + .2, 0, 1) / (1 + (dl / r) ** 2)) * (.35 + .65 * ao[:, None])
    rgb = np.zeros((w * h, 3)); rgb[i] = col; D = np.full(w * h, 1e9); D[i] = t[i]

    def project(q):
        v = np.array(q, float) - eye; z = v @ fw; return w / 2 + v @ rt / z * F, h / 2 - v @ up / z * F, F / z
    return rgb.reshape(h, w, 3), hit.reshape(h, w), D.reshape(h, w), project


def noise3(p, cell, seed=0):
    r = np.random.default_rng(seed).random(4096); q = p / cell; i = np.floor(q).astype(int); f = q - i; f = f * f * (3 - 2 * f); s = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                k = ((i[..., 0] + a) * 157 + (i[..., 1] + b) * 1131 + (i[..., 2] + c) * 2741) % 4096
                s = s + r[k] * (f[..., 0] if a else 1 - f[..., 0]) * (f[..., 1] if b else 1 - f[..., 1]) * (f[..., 2] if c else 1 - f[..., 2])
    return s


# --- finish --------------------------------------------------------------------------------------
def kuwahara(img, r):
    """Brush look: every pixel takes the mean of its calmest quadrant (soft choice between the four)."""
    lum = img[..., :3].mean(-1); k = r + 1; out = 0; tot = 0
    bm = blur1(img, r); m = blur1(lum[..., None], r)[..., 0]; v = np.clip(blur1((lum ** 2)[..., None], r)[..., 0] - m * m, 0, None); o = (r + 1) // 2 + r // 3
    for dx in (-o, o):
        for dy in (-o, o):
            wv = 1 / (1e-5 + np.roll(np.roll(v, dy, 0), dx, 1)) ** 2.; out = out + np.roll(np.roll(bm, dy, 0), dx, 1) * wv[..., None]; tot = tot + wv
    return out / tot[..., None]


def blur1(a, r):
    return box1(a, r * .5)


def finish(img, seed, r=3, tone=None, a=None, lev=None):
    if lev: img = np.clip((img - lev[0]) / (lev[1] - lev[0]), 0, 1.4) ** lev[2]
    P_ = 12; img = np.pad(img, ((P_, P_), (P_, P_), (0, 0)), 'edge'); a = np.pad(a, P_, 'edge') if a is not None else None; W, H = img.shape[1], img.shape[0]
    x = np.clip(img, 0, 1.4); x = np.where(x > .75, .75 + .25 * np.tanh((x - .75) / .25), x)      # soft highlights
    if a is not None: x = np.dstack([x * a[..., None], a])
    x = kuwahara(x, r) * .8 + x * .2; x = kuwahara(x, 2) * .6 + x * .4
    if a is not None: a = np.clip(x[..., 3], 0, 1); x = x[..., :3] / np.clip(a, .02, 1)[..., None]
    n = fbm(W, H, 5, seed, 3) - .5; n2 = np.asarray(Image.fromarray(noise(W // 6 + 1, H, 1.6, seed + 3).astype(np.float32)).resize((W, H), Image.BICUBIC)) - .5
    x = x * (1 + .10 * n + .07 * n2)[..., None]                                                 # canvas and bristles
    g = x.mean(-1, keepdims=True); x = g + (x - g) * .88
    if tone is not None: x = x * (1 - .07) + tone * .07
    c = slice(P_, -P_); return np.clip(x, 0, 1)[c, c], a[c, c] if a is not None else None


def save(name, rgb, a=None, q=80):
    im = Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8))
    if a is not None: im.putalpha(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)))
    im.save(name, quality=q, method=6)
