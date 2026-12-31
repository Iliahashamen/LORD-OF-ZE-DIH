"""Orc versions of the mine, the lumber yard and the quarry: the same houses taken over, sooty and red, with flags, stakes and skulls' worth of junk.
python3 tools/orc_works.py   (reads and writes assets/hd/buildings)"""
import json, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hd
A = hd.A; J = json.load(open(A + "buildings/buildings.json")); D = json.load(open(A + "terrain/decor.json")); dec = Image.open(A + "hd/terrain/decor.pic").convert("RGBA")
pic = lambda n: Image.open(A + f"hd/buildings/{n}.pic").convert("RGBA")
def deco(n): r = D[n]["rect"]; return dec.crop((r[0], r[1], r[0] + r[2], r[1] + r[3]))


def grime(im, roof, k):
    a = np.asarray(im).astype(np.float32); c = a[..., :3]; l = c.mean(2, keepdims=True); s = c.max(2) - c.min(2); snow = np.clip((l[..., 0] - 175) / 40, 0, 1) * (s < 40)
    warm = np.clip((c[..., 0] - c[..., 2] - 12) / 30, 0, 1)[..., None]                      # wood and thatch
    t = c * .80 * (1 - k) + k * l * np.array(roof) * .92; t = t * (1 - warm * .5) + (c * np.array([.80, .60, .50])) * warm * .5
    a[..., :3] = t * (1 - snow[..., None]) + c * np.array([.94, .93, .92]) * snow[..., None]; return Image.fromarray(a.clip(0, 255).astype(np.uint8))


def make(name, src, roof, k, put, pad=(70, 50, 70, 40)):
    b = grime(pic(src), roof, k); W = Image.new("RGBA", (b.width + pad[0] + pad[2], b.height + pad[1] + pad[3])); f = J[src]["foot"]
    for n, x, y, z, s in sorted(put, key=lambda q: q[3]):
        if z >= 0: continue
        q = n if isinstance(n, Image.Image) else deco(n) if n in D else pic(n); q = q.resize((int(q.width * s), int(q.height * s)), Image.LANCZOS); W.alpha_composite(q, (x, y))
    W.alpha_composite(b, (pad[0], pad[1]))
    for n, x, y, z, s in put:
        if z < 0: continue
        q = deco(n) if n in D else pic(n); q = q.resize((int(q.width * s), int(q.height * s)), Image.LANCZOS); W.alpha_composite(q, (x, y))
    x0, y0, x1, y1 = W.getbbox(); W = W.crop((x0, y0, x1, y1)); hd.save(hd.steps(np.asarray(W).copy()), "buildings/" + name, 84)
    J[name] = dict(foot=[f[0] + (pad[0] - x0) / 2, f[1] + (pad[1] - y0) / 2], size=[W.width / 2, W.height / 2], res=2); return W


def main():
    o = []
    g = pic("goldmine"); o.append(make("orc_mine", "goldmine", (1.10, .82, .66), .55, [("flag_orc", 20, 150, 1, 1.0), ("spikes", g.width - 40, 160, 1, .85), ("spikes", 70, g.height - 40, 1, .85)]))
    g = pic("lumberyard"); o.append(make("orc_lumber", "lumberyard", (1.02, .74, .60), .5, [("flag_orc", g.width + 20, 130, 1, 1.0), ("spikes", 6, 275, 1, .85), ("stump", g.width - 30, g.height - 10, 1, 1.0)]))
    g = pic("quarry"); o.append(make("orc_quarry", "quarry", (1.05, .86, .74), .45, [("flag_orc", 30, 120, 1, 1.0), ("spikes", g.width - 20, 230, 1, .85), ("spikes", 10, g.height - 50, 1, .85)]))
    json.dump(J, open(A + "buildings/buildings.json", "w"), separators=(",", ":")); return o


if __name__ == "__main__":
    o = main(); T = Image.new("RGB", (sum(i.width for i in o) + 40, max(i.height for i in o)), (150, 156, 164)); x = 0
    for i in o: T.paste(i, (x, T.height - i.height), i); x += i.width + 20
    T.save("/tmp/look/o.png")
