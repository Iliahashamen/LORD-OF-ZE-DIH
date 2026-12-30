"""HUD portraits: a unit's own frame, enlarged 4x with Real-ESRGAN general-x4v3 (BSD-3) so no pixel steps show.
Usage: gen_portraits.py <realesr-general-x4v3.pth>   Weights: github.com/xinntao/Real-ESRGAN/releases v0.2.5.0"""
import zipfile, pickle, numpy as np
from collections import OrderedDict
def load(path):
    z = zipfile.ZipFile(path); root = z.namelist()[0].split('/')[0]
    class U(pickle.Unpickler):
        def find_class(s, m, n):
            if (m, n) == ('collections', 'OrderedDict'): return OrderedDict
            if n == '_rebuild_tensor_v2': return lambda st, off, size, stride, *a: np.frombuffer(st, np.float32)[off:off + int(np.prod(size))].reshape(size)
            if n == 'FloatStorage': return 'f'
            raise pickle.UnpicklingError(m + '.' + n)
        def persistent_load(s, pid): return z.read(f'{root}/data/{pid[2]}')
    d = U(z.open(f'{root}/data.pkl')).load(); return d.get('params', d.get('params_ema', d))
def conv(x, w, b):
    p = np.pad(x, ((0, 0), (1, 1), (1, 1)), mode='edge'); H, W = x.shape[1:]
    v = np.lib.stride_tricks.sliding_window_view(p, (3, 3), axis=(1, 2)).transpose(1, 2, 0, 3, 4).reshape(H * W, -1)
    return (v @ w.reshape(w.shape[0], -1).T + b).T.reshape(-1, H, W)
def up(rgb, P):
    """rgb float HxWx3 0..1 -> 4x"""
    x = i = rgb.transpose(2, 0, 1).astype(np.float32); n = max(int(k.split('.')[1]) for k in P)
    for k in range(0, n + 1):
        w = P.get(f'body.{k}.weight')
        x = np.where(x > 0, x, x * w[:, None, None]) if w.ndim == 1 else conv(x, w, P[f'body.{k}.bias'])
    H, W = x.shape[1:]; y = x.reshape(3, 4, 4, H, W).transpose(0, 3, 1, 4, 2).reshape(3, H * 4, W * 4)
    return np.clip(y + i.repeat(4, 1).repeat(4, 2), 0, 1).transpose(1, 2, 0)


import sys, os, glob, json
from PIL import Image, ImageFilter
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."); OUT = ROOT + "/assets/ui/portraits"
ORC = {"zazi", "orc", "orc_archer", "ogre", "warg", "troll"}
# part of the body height shown, and the direction row
SHOW = {"catapult": 1.15, "warg": .95, "troll": .9, "ogre": .74, "zazi": .74}
DIR = {"catapult": 3, "warg": 1}
W, H = 200, 232


def one(n, P):
    j = json.load(open(f"{ROOT}/assets/units/{n}.json")); w, h = j["cell"]; d = DIR.get(n, 2); a = "idle"
    y = (j["anims"][a]["row"] + d) * h; f = Image.open(f"{ROOT}/assets/units/{n}.png").convert("RGBA").crop((0, y, w, y + h))
    tone = np.array((66, 40, 34) if n in ORC else (50, 60, 78), np.float32); yy, xx = np.mgrid[0:h, 0:w]
    A = np.asarray(f, np.float32); al = A[..., 3] / 255; shade = A[..., :3].sum(2) < 60                       # the cast shadow is dark and half clear
    body = (al > .5) & ~shade; rows = np.nonzero(body.sum(1) > 1)[0]; cols = np.nonzero(body.any(0))[0]; y0, y1 = rows[0], rows[-1]; bh = y1 - y0
    top = body[y0:y0 + max(5, int(bh * .3))]; cx = np.nonzero(top)[1].mean() if n not in ("catapult", "warg") else (cols[0] + cols[-1]) / 2
    ch = bh * SHOW.get(n, .66); cw = ch * W / H
    if n in ("catapult", "warg"): cw = max(cw, (cols[-1] - cols[0]) * 1.06); ch = cw * H / W; top_y = (y0 + y1) / 2 - ch / 2
    else: top_y = y0 - ch * .10
    pad = 40; bg = np.tile(tone, (h + 2 * pad, w + 2 * pad, 1)); q = np.pad(A, ((pad, pad), (pad, pad), (0, 0))); k = q[..., 3:] / 255; c = bg * (1 - k) + q[..., :3] * k
    x0 = int(max(0, cx + pad - cw / 2 - 6)); t0 = int(max(0, top_y + pad - 6)); crop = c[t0:t0 + int(ch) + 14, x0:x0 + int(cw) + 14] / 255
    big = Image.fromarray((up(crop, P) * 255).astype(np.uint8)); ox, oy = (cx + pad - cw / 2 - x0) * 4, (top_y + pad - t0) * 4
    im = np.asarray(big.resize((W, H), Image.LANCZOS, (ox, oy, ox + cw * 4, oy + ch * 4)), np.float32)
    yy, xx = np.mgrid[0:H, 0:W]; g = im.mean(2, keepdims=True); im = g + (im - g) * .84                      # muted like the field
    lum = 1.10 - .42 * np.clip(np.hypot((xx - W * .46) / W, (yy - H * .36) / H) * 1.5, 0, 1) ** 1.6
    Image.fromarray((im * lum[..., None]).clip(0, 255).astype(np.uint8)).save(f"{OUT}/{n}.png", optimize=True)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True); P = load(sys.argv[1])
    for p in sorted(glob.glob(ROOT + "/assets/units/*.json")):
        n = os.path.basename(p)[:-5]
        if n != "projectile": one(n, P)
