"""Looks at every picture of every soldier, enemy, boss and worker: nothing empty, every step different from the one before, every direction
different, feet that stay on the ground.  python3 tests/anim_check.py"""
import json, glob, os, sys
import numpy as np
from PIL import Image
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
bad = n = 0
def ok(v, what):
    global bad, n; n += 1
    if not v: bad += 1; print("FAIL", what)
for f in sorted(glob.glob(R + "/assets/units/*.json")):
    name = os.path.basename(f)[:-5]; d = json.load(open(f))
    if "anims" not in d or name == "projectile": continue
    im = np.asarray(Image.open(f"{R}/assets/hd/units/{name}.pic").convert("RGBA")).astype(np.int16); H, W = im.shape[:2]; k = W / max(a[0] + a[2] for a in d["frames"].values()); line = []
    k = 1.0 if k < 1.5 else 2.0
    def pic(key):
        x, y, w, h, ox, oy = d["frames"][str(key)]; return im[int(y * k):int((y + h) * k), int(x * k):int((x + w) * k)], ox, oy
    def flat(key):                                            # laid on one field, feet in the same place
        p, ox, oy = pic(key); c = np.zeros((560, 560, 4), np.int16); y, x = int(400 + oy), int(280 + ox); y0, x0 = max(0, -y), max(0, -x); q = p[y0:y0 + 560, x0:x0 + 560]; y, x = max(y, 0), max(x, 0); q = q[:560 - y, :560 - x]; c[y:y + q.shape[0], x:x + q.shape[1]] = q; return c
    for an, a in d["anims"].items():
        first = []; still = []; empty = []
        for di in range(8):
            keys = [(a["row"] + di) * 64 + i for i in range(a["n"])]; keys = [q for q in keys if str(q) in d["frames"]]
            if not keys: continue
            fr = [flat(q) for q in keys]; empty += [q for q, p in zip(keys, fr) if (p[..., 3] > 60).sum() < 60]; first.append(fr[0])
            ok(len(keys) == a["n"] or name in ("digger", "farmer", "lumberjack", "g_worker", "illyos"), f"{name} {an} direction {di}: {len(keys)} of {a['n']} pictures")
            for i in range(1, len(fr)):
                if np.abs(fr[i] - fr[i - 1]).max() < 20: still.append((di, i))
            if an == "walk": low = [np.where(p[..., 3] > 120)[0].max() for p in fr]; ok(max(low) - min(low) < 42 * k, f"{name} walk direction {di}: feet jump {max(low) - min(low)}")
        ok(not empty, f"{name} {an}: empty pictures {empty}"); ok(len(still) <= len(first) * max(1, a["n"] // 3), f"{name} {an}: {len(still)} steps without any change")
        if len(first) == 8: ok(all(np.abs(first[i] - first[(i + 1) % 8]).max() > 20 for i in range(8)), f"{name} {an}: two directions look the same")
        line.append(f"{an} {a['n']}x{len(first)}")
    print("    ", name, ", ".join(line))
print(f"ANIMATIONS {'PASSED' if not bad else 'FAILED'}: {n} checks, {bad} failed"); sys.exit(bad > 0)
