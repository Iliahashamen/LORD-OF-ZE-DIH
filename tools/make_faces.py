"""HUD portraits from the painted Battle for Wesnoth portraits (GPL-2.0-or-later, Ubuntu package wesnoth-1.16-data).
Usage: make_faces.py <.../data/core/images/portraits>"""
import sys, os
import numpy as np
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."); OUT = ROOT + "/assets/ui/portraits"; W, H = 320, 372
# name: source, centre x, top y, width of the crop in source pixels, recolour red cloth to our blue
F = {"dyson": ("dwarves/lord", 128, 30, 210, 1), "archer": ("humans/longbowman", 160, 0, 230, 1), "shieldman": ("humans/swordsman", 175, 18, 250, 1),
     "swordsman": ("humans/swordsman-2", 192, 12, 220, 1), "footman": ("humans/pikeman", 125, 110, 235, 1), "axeman": ("dwarves/fighter", 140, 50, 235, 1),
     "knight": ("humans/royal-guard", 185, 18, 240, 1), "healer": ("humans/mage-light", 222, 0, 235, 0), "farmer": ("humans/peasant", 142, 15, 235, 0),
     "builder": ("humans/ruffian", 250, 15, 230, 0), "lumberjack": ("dwarves/scout", 120, 75, 220, 0), "miner": ("dwarves/explorer", 175, 50, 235, 0),
     "orc": ("orcs/grunt", 230, 0, 245, 0), "orc_archer": ("orcs/crossbowman", 190, 0, 240, 0), "ogre": ("monsters/ogre", 205, 0, 270, 0),
     "warg": ("wolves/wolf-dark", 178, 20, 260, 0), "troll": ("trolls/troll-rocklobber", 285, 0, 280, 0), "monach": ("undead/ghoul", 250, 5, 330, 0), "john": ("orcs/warlord", 205, 40, 250, 0)}
FOE = {"orc", "orc_archer", "ogre", "warg", "troll", "monach", "john"}


def blue(a):
    im = Image.fromarray(a[..., :3].astype(np.uint8)).convert("HSV"); q = np.asarray(im).astype(np.float32); h, s = q[..., 0], q[..., 1]
    red = np.minimum(np.abs(h), np.abs(255 - h)); m = np.clip((13 - red) / 5, 0, 1) * np.clip((s - 120) / 40, 0, 1)
    b = q.copy(); b[..., 0] = 152; b[..., 1] *= .72; b = np.asarray(Image.fromarray(b.astype(np.uint8), "HSV").convert("RGB"), np.float32)
    o = a.copy(); o[..., :3] = a[..., :3] * (1 - m[..., None]) + b * m[..., None]; return o


def back(foe):
    yy, xx = np.mgrid[0:H, 0:W]; t = np.array((96, 60, 48) if foe else (74, 90, 116), np.float32); r = np.hypot((xx - W * .5) / W, (yy - H * .36) / H)
    return t[None, None] * (1.12 - 1.15 * np.clip(r, 0, .8))[..., None]


if __name__ == "__main__":
    for n, (src, cx, y0, w, rec) in F.items():
        a = np.asarray(Image.open(f"{sys.argv[1]}/{src}.png").convert("RGBA"), np.float32)
        if rec: a = blue(a)
        h = w * H / W; p = 300; a = np.pad(a, ((p, p), (p, p), (0, 0))); pm = np.dstack([a[..., :3] * a[..., 3:] / 255, a[..., 3]])
        box = (cx - w / 2 + p, y0 - 10 + p, cx + w / 2 + p, y0 - 10 + h + p)
        q = np.dstack([np.asarray(Image.fromarray(pm[..., i]).resize((W, H), Image.LANCZOS, box)) for i in range(4)]).clip(0, 255); al = q[..., 3:] / 255
        c = q[..., :3]; c = np.where(c > 0, 255 * (c / 255) ** .86, 0)                                    # a little lighter: they are shown small
        o = back(n in FOE) * (1 - al) + c
        Image.fromarray(o.clip(0, 255).astype(np.uint8)).save(f"{OUT}/{n}.png", optimize=True)
    ic = Image.open(ROOT + "/assets/ui/icons/catapult.png").convert("RGBA"); ic = ic.crop(ic.getbbox()); k = 270 / max(ic.size); ic = ic.resize((int(ic.width * k), int(ic.height * k)), Image.LANCZOS)
    o = Image.fromarray(back(False).clip(0, 255).astype(np.uint8)); o.paste(ic, ((W - ic.width) // 2, (H - ic.height) // 2), ic); o.save(f"{OUT}/catapult.png", optimize=True)
