"""Flags and town walls in the colours of the people who live there: orcs grey with red claw marks, goblins green with red.
Works on the red pictures of the first version (flag_orc, gate, gate_broken, walltower as they were before 31 December 2026, 17:00, in git):
xvfb-run -a python3 tools/faction_colors.py <folder with the red pictures>"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "cyborg"))
import hd, render
import orc_houses as O
A = hd.A; SRC = sys.argv[1]; J = json.load(open(A + "buildings/buildings.json"))


def swap(n, field, mark):
    """Red cloth and paint become the field colour, the black marks on it the mark colour."""
    a = np.asarray(Image.open(f"{SRC}/{n}.pic").convert("RGBA")).astype(np.float32); c = a[..., :3] / 255; l = c @ np.array([.5, .4, .1], np.float32)
    red = np.clip((c[..., 0] - np.maximum(c[..., 1], c[..., 2]) * 1.35 - .06) / .10, 0, 1) * (a[..., 3] > 40); area = nd.binary_closing(red > .5, np.ones((9, 9)), iterations=1)
    dark = np.clip((.22 - c.max(2)) / .08, 0, 1) * area * (1 - red); big = nd.binary_opening(dark > .4, np.ones((3, 3))); dark *= nd.binary_dilation(big, iterations=2)
    f = np.array(field) * (l / .30)[..., None]; m = np.array(mark) * np.clip(.75 + l * 2.2, 0, 1.3)[..., None]
    o = c * (1 - red[..., None]) + f * red[..., None]; o = o * (1 - dark[..., None]) + m * dark[..., None]; a[..., :3] = (o * 255).clip(0, 255); return a.astype(np.uint8)


def shroom(im):
    """The red mushroom of the goblins, on a cloth of its own."""
    k = 4; g = Image.new("RGBA", (im.width * k, im.height * k)); d = ImageDraw.Draw(g); x, y = 50 * k, 52 * k
    d.polygon([(x - 6 * k, y), (x + 6 * k, y), (x + 8 * k, y + 17 * k), (x - 8 * k, y + 17 * k)], fill=(214, 196, 150, 255)); d.pieslice((x - 22 * k, y - 20 * k, x + 22 * k, y + 20 * k), 180, 360, fill=(196, 28, 22, 255), outline=(70, 10, 8, 255), width=k)
    for a, b, r in ((-11, -7, 3), (0, -13, 3.4), (11, -6, 3), (3, -4, 2.2)): d.ellipse((x + (a - r) * k, y + (b - r) * k, x + (a + r) * k, y + (b + r) * k), fill=(240, 228, 196, 255))
    g = g.rotate(-6, center=(x, y), resample=Image.BICUBIC).resize(im.size, Image.LANCZOS); im.alpha_composite(g); return im


def trophy(im, at, s, tusks):
    """A horned skull over the gate."""
    r = render.Renderer(400, 300, 100 * s, (200, 170), ss=3, pitch=20., snow=.8); P = O.skull((0, 0, 0), .55, O.EMBER)
    if tusks: P += O.tusk((-1.05, -.2, 0), -1, 1.1, .13, .4) + O.tusk((1.05, -.2, 0), 1, 1.1, .13, .4)
    q = Image.fromarray((r.draw(P, 0.) * 255).clip(0, 255).astype("u1")); im.alpha_composite(q, (max(0, at[0] - 200), max(0, at[1] - 170))) if at[1] >= 170 else im.alpha_composite(q.crop((0, 170 - at[1], 400, 300)), (at[0] - 200, 0)); return im


out = []
for n, to, f, m in (("flag_orc", "flag_orc", (.44, .44, .46), (.74, .09, .07)), ("flag_orc", "flag_goblin", (.13, .42, .13), (.80, .12, .09)), ("gate", "gate", (.33, .33, .35), (.66, .09, .07)), ("gate_broken", "gate_broken", (.33, .33, .35), (.66, .09, .07)), ("walltower", "walltower", (.40, .40, .42), (.70, .09, .07))):
    a = swap(n, f, tuple(np.array(f) * 1.32) if to == "flag_goblin" else m); im = Image.fromarray(a)
    if to == "flag_goblin": im = shroom(im)
    if to == "gate": im = trophy(im, (190, 165), .95, True)
    a = np.asarray(im); hd.save(a.copy(), "buildings/" + to, 88); J[to] = J[n]; out.append(Image.fromarray(a))
json.dump(J, open(A + "buildings/buildings.json", "w"), separators=(",", ":"))
S = Image.new("RGB", (sum(i.width + 10 for i in out), 480), (150, 156, 164)); x = 0
for i in out: S.paste(i, (x, 470 - i.height), i); x += i.width + 10
S.save("/tmp/look/flags.png")
