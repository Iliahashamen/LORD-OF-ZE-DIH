"""HUD portraits from the painted Battle for Wesnoth portraits (GPL-2.0-or-later, Ubuntu package wesnoth-1.16-data).
Usage: make_faces.py <.../data/core/images/portraits>"""
import sys, os
import numpy as np
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."); OUT = ROOT + "/assets/ui/portraits"; W, H = 320, 372
# name: source, centre x, top y, width of the crop in source pixels, recolour red cloth to our blue
# DYSON is not in the list: his face (light skin, blue eyes) was painted afterwards, see docs/CONTRACT.md
F = {"archer": ("humans/longbowman", 160, 0, 230, 1), "shieldman": ("humans/swordsman", 175, 18, 250, 1),
     "swordsman": ("humans/swordsman-2", 192, 12, 220, 1), "footman": ("humans/pikeman", 125, 110, 235, 1), "axeman": ("dwarves/fighter", 140, 50, 235, 1),
     "knight": ("humans/royal-guard", 185, 18, 240, 1), "healer": ("humans/mage-light", 222, 0, 235, 0), "farmer": ("humans/peasant", 142, 15, 235, 0),
     "lumberjack": ("dwarves/scout", 120, 75, 220, 0), "miner": ("dwarves/explorer", 175, 50, 235, 0),
     "orc": ("orcs/grunt", 230, 0, 245, 0), "orc_archer": ("orcs/crossbowman", 190, 0, 240, 0), "ogre": ("monsters/ogre", 205, 0, 270, 0),
     "warg": ("wolves/wolf-dark", 178, 20, 260, 0), "troll": ("trolls/troll-rocklobber", 285, 0, 280, 0), "monach": ("undead/ghoul", 250, 5, 330, 0), "john": ("orcs/warlord", 205, 40, 250, 0),
     "c_levy": ("humans/halberdier", 150, 60, 250, 0), "c_coil": ("humans/heavy-infantry", 170, 20, 250, 0), "c_charger": ("humans/cavalier", 140, 10, 290, 0), "c_walker": ("drakes/warden", 190, 0, 270, 0), "ilam": ("humans/iron-mauler", 165, 20, 270, 0),
     "g_cutter": ("goblins/spearman", 232, 62, 225, 0), "g_spear": ("goblins/impaler", 178, 132, 215, 0), "g_bomber": ("goblins/pillager", 285, 8, 200, 0),
     "g_boar": ("monsters/woodland_boar", 255, 28, 235, 0), "g_beast": ("trolls/troll", 235, 25, 290, 0), "g_junk": ("goblins/rouser", 178, 84, 215, 0)}
# Cyborgs: soot and rust on the armour, fire behind the visor. Points in the finished 320x372 picture: [line], width
FIRE = {"c_levy": [([(161, 187), (193, 190), (227, 192)], 6)], "c_coil": [([(158, 141), (172, 139)], 9), ([(188, 143), (201, 142)], 9)], "c_charger": [([(172, 107), (198, 112)], 5), ([(207, 112), (218, 112)], 5)],
        "c_walker": [([(212, 199), (228, 204)], 9), ([(206, 233), (222, 262), (252, 268)], 7)], "ilam": [([(126, 107), (148, 111), (172, 108)], 7), ([(148, 111), (148, 158)], 5)]}


def burn(o, n):
    from PIL import ImageDraw, ImageFilter
    l = o.mean(2, keepdims=True); o = (l + (o - l) * .55) * np.array([1.0, .86, .74]) * .93; m = Image.new("L", (W * 3, H * 3))
    for p, w in FIRE[n]: ImageDraw.Draw(m).line([(x * 3, y * 3) for x, y in p], fill=255, width=w * 3, joint="curve")
    b = lambda r: np.asarray(m.filter(ImageFilter.GaussianBlur(r * 3)).resize((W, H), Image.LANCZOS), np.float32)[..., None] / 255
    core = b(.8); o = o * (1 - core) + np.array([255, 196, 92]) * core; return o + b(4) * np.array([255, 118, 24]) * 1.0 + b(15) * np.array([255, 84, 16]) * 1.1


FOE = {"orc", "orc_archer", "ogre", "warg", "troll", "monach", "john", "c_levy", "c_coil", "c_charger", "c_walker", "ilam", "g_cutter", "g_spear", "g_bomber", "g_boar", "g_beast", "g_junk"}


def green(o, n):
    """Goblins are green here. Only skin: warm, not too strong, not dark."""
    q = o / 255; l = q.mean(2, keepdims=True); mx, mn = q.max(2, keepdims=True), q.min(2, keepdims=True); s = (mx - mn) / np.maximum(mx, .05)
    if n == "g_beast": m = np.clip((.30 - s) / .1, 0, 1) * np.clip((l - .1) / .1, 0, 1) * .75; t = l * np.array([.92, 1.06, .62])
    else: m = np.clip((s - .20) / .1, 0, 1) * np.clip((.66 - s) / .1, 0, 1) * np.clip((q[..., :1] - q[..., 2:] - .06) / .06, 0, 1) * np.clip((mx - .30) / .12, 0, 1); t = mx * np.array([.62, .84, .34])
    from PIL import ImageFilter
    if n == "g_bomber": yy, xx = np.mgrid[0:H, 0:W]; e = lambda x, y, a, b: np.clip((1.25 - np.hypot((xx - x) / a, (yy - y) / b)) / .25, 0, 1)[..., None]; m = m * np.maximum.reduce([e(172, 148, 46, 40), e(115, 112, 24, 34), e(135, 320, 70, 45)])
    m = np.asarray(Image.fromarray((m[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)), np.float32)[..., None] / 255; return (q * (1 - m) + t * m) * 255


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
        if len(sys.argv) > 2 and n not in sys.argv[2:]: continue
        a = np.asarray(Image.open(f"{sys.argv[1]}/{src}.png").convert("RGBA"), np.float32)
        if rec: a = blue(a)
        h = w * H / W; p = 300; a = np.pad(a, ((p, p), (p, p), (0, 0))); pm = np.dstack([a[..., :3] * a[..., 3:] / 255, a[..., 3]])
        box = (cx - w / 2 + p, y0 - 10 + p, cx + w / 2 + p, y0 - 10 + h + p)
        q = np.dstack([np.asarray(Image.fromarray(pm[..., i]).resize((W, H), Image.LANCZOS, box)) for i in range(4)]).clip(0, 255); al = q[..., 3:] / 255
        c = q[..., :3]; c = np.where(c > 0, 255 * (c / 255) ** .86, 0)                                    # a little lighter: they are shown small
        o = back(n in FOE) * (1 - al) + c
        if n.startswith("g_") and n != "g_boar": o = green(o, n)
        if n in FIRE: o = burn(o, n)
        Image.fromarray(o.clip(0, 255).astype(np.uint8)).save(f"{OUT}/{n}.png", optimize=True)
    ic = Image.open(ROOT + "/assets/ui/icons/catapult.png").convert("RGBA"); ic = ic.crop(ic.getbbox()); k = 270 / max(ic.size); ic = ic.resize((int(ic.width * k), int(ic.height * k)), Image.LANCZOS)
    o = Image.fromarray(back(False).clip(0, 255).astype(np.uint8)); o.paste(ic, ((W - ic.width) // 2, (H - ic.height) // 2), ic); o.save(f"{OUT}/catapult.png", optimize=True)
