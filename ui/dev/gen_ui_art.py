#!/usr/bin/env python3
"""Generates the carved stone / riveted iron UI kit and gold relief icons (needs numpy, opencv, scipy, cairosvg, pillow).
Everything is authored at 2x: the theme draws it at half size so it stays crisp at 2560x1440."""
import sys, os, io, numpy as np, cv2, cairosvg
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt as edt
ROOT = sys.argv[1] if len(sys.argv) > 1 else "."
OUT = ROOT + "/assets/ui"; ICO = OUT + "/icons"; os.makedirs(ICO, exist_ok=True)
LIGHT = np.array([-.52, -.62, .59]); LIGHT /= np.linalg.norm(LIGHT)

def per_noise(n, cells, seed):
    g = np.random.default_rng(seed).normal(size=(cells, cells)).astype(np.float32)
    g = np.pad(g, 4, mode="wrap"); s = n / cells
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    o = cv2.remap(g, xx / s + 4, yy / s + 4, cv2.INTER_CUBIC); return o / o.std()
def fbm(n, base, octs, seed, gain=.5):
    o = sum(per_noise(n, base * 2**i, seed + i) * gain**i for i in range(octs)); return o / o.std()
def normals(h):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
    n = np.stack([-gx, -gy, np.ones_like(h)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)
def light(h, amb=.42, spec=0., p=18):
    n = normals(h); d = np.clip(n @ LIGHT, 0, 1)
    hv = LIGHT + np.array([0, 0, 1]); hv /= np.linalg.norm(hv)
    return amb + (1 - amb) * d / LIGHT[2], spec * np.clip(n @ hv, 0, 1) ** p
def save(name, rgb, a=None):
    im = np.clip(rgb, 0, 1)
    im = im if a is None else np.dstack([im, np.clip(a, 0, 1)])
    Image.fromarray((im * 255 + .5).astype(np.uint8)).save(f"{OUT}/{name}.png", optimize=True)

# ---------- stone ----------
def stone(n, seed, scale=1.):
    b = fbm(n, 5, 7, seed, .55); f = fbm(n, 60, 4, seed + 50, .6)
    pits = np.clip(fbm(n, 34, 3, seed + 80) - 1.15, 0, 2)
    warp = per_noise(n, 8, seed + 5) * .9
    vein = np.exp(-np.abs(fbm(n, 4, 4, seed + 120, .5) + warp * .2) * 26)
    crack = np.exp(-np.abs(fbm(n, 3, 5, seed + 160, .52)) * 60) * np.clip(per_noise(n, 5, seed + 9), 0, 1)
    h = b * 1.5 + f * .55 - pits * 2.6 - crack * 3.4
    l, s = light(h * scale, .40, .10, 14)
    base = np.array([.205, .222, .232]) * (1 + b[..., None] * .10 + f[..., None] * .035)
    base = base * (1 - .55 * np.clip(pits, 0, 1)[..., None]) * (1 - .6 * crack[..., None]) + vein[..., None] * np.array([.075, .070, .050])
    return base * l[..., None] + s[..., None]
ST = stone(1024, 21)
save("stone", ST[..., :3])
def tile(w, h, ox=0, oy=0):
    return np.roll(ST, (-oy, -ox), (0, 1))[np.ix_(np.arange(h) % 1024, np.arange(w) % 1024)]

# ---------- shape helpers ----------
def sdf_round(w, h, r, inset=0.):
    y, x = np.mgrid[0:h, 0:w] + .5
    qx = np.abs(x - w/2) - (w/2 - inset - r); qy = np.abs(y - h/2) - (h/2 - inset - r)
    return -(np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r)   # >0 inside
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t*t*(3-2*t)
def metal(w, h, seed, tone=(.30, .315, .33)):
    n = fbm(1024, 14, 6, seed, .6)[:h, :w] if max(w, h) <= 1024 else cv2.resize(fbm(1024, 14, 6, seed, .6), (w, h))
    sc = np.clip(per_noise(1024, 200, seed+3)[:h, :w] - 1.6, 0, 1) if max(w, h) <= 1024 else 0
    return np.array(tone) * (1 + n[..., None] * .09) , n * .35 - sc * .6
def rivet(H, C, x, y, r):
    yy, xx = np.mgrid[0:H.shape[0], 0:H.shape[1]] + .5; d = np.hypot(xx - x, yy - y)
    H += np.where(d < r, np.sqrt(np.maximum(r*r - d*d, 0)) * .95, 0) - 2.2 * np.exp(-((d - r - 1.2) / 1.5) ** 2)
    C *= (1 - .5 * np.exp(-((d - r - 1.5) / 2.) ** 2))[..., None]
    C[d < r] = C[d < r] * .4 + np.array([.42, .36, .25]) * .75

def frame(name, w, h, band, r, rivets=(), gold=True, seed=3, corner=0, hollow=True):
    """Iron band with a bevel, a thin gold inlay and rivets; the middle stays transparent (stone is tiled below it)."""
    d = sdf_round(w, h, r, 2); col, H = metal(w, h, seed)
    prof = np.minimum(d, 5) * 1.0 - 1.2 * smooth(band - 5, band, d) * 5
    if gold:
        g = np.exp(-((d - band * .62) / 1.5) ** 2); H = H + prof - 1.5 * np.exp(-((d - band*.62) / 3.) ** 2) + 1.7 * g
        col = col * (1 - g[..., None]) + np.array([.62, .46, .20]) * g[..., None]
    else: H = H + prof
    if corner:
        y, x = np.mgrid[0:h, 0:w]; cx = np.minimum(x, w-1-x); cy = np.minimum(y, h-1-y)
        plate = (cx + cy < corner * 1.55) & (np.maximum(cx, cy) < corner) & (d > 0)
        pd = np.minimum(edt(plate), 4); H = np.where(plate, pd * 1.1 + 5 + per_noise(1024, 90, 8)[:h, :w] * .3, H)
        mt, _ = metal(w, h, seed + 7, (.345, .345, .335)); col = np.where(plate[..., None], mt, col)
    for x, y, rr in rivets: rivet(H, col, x, y, rr)
    l, s = light(H, .34, .34, 26); rgb = col * l[..., None] + s[..., None] * np.array([1, .96, .88])
    a = smooth(0, 1.6, d)
    inside = d - band
    if hollow:
        keep = plate if corner else np.zeros_like(d, bool)
        ina = np.where(keep, 1, 1 - smooth(-1, .6, inside))
        shade = np.where(inside > 0, .62 * np.exp(-inside / 7.), 0)     # inner shadow over the stone
        aa = np.maximum(a * ina, 0); al = np.maximum(aa, shade * a)
        rgb = np.where((aa > shade)[..., None], rgb, 0); a = al
    save(name, rgb, a)

R = lambda w, h, o, r=5.: [(o, o, r), (w-o, o, r), (o, h-o, r), (w-o, h-o, r)]
frame("frame_panel", 1024, 1024, 24, 14, R(1024, 1024, 21, 6.5), corner=42)
frame("frame_slim", 512, 512, 12, 8, (), seed=5)
frame("frame_card", 96, 96, 9, 7, (), seed=6)
# ornate bar edge (top bar underside / bottom frame lip): horizontally tileable
def lip(name, w=256, h=28):
    y = np.arange(h)[:, None] * np.ones((1, w)); d = np.minimum(y, h - 1 - y) + .5
    n = fbm(256, 8, 5, 31)[:h, :w]; col = np.array([.30, .315, .33]) * (1 + n[..., None] * .08)
    H = np.minimum(d, 5.) + n * .3; g = np.exp(-((d - 9) / 1.4) ** 2); H += g * 1.6
    col = col * (1 - g[..., None]) + np.array([.62, .46, .20]) * g[..., None]
    rivet(H, col, w/2, h/2, 5.2); l, s = light(H, .34, .34, 26); save(name, col * l[..., None] + s[..., None])
lip("lip")

# ---------- buttons: stone slab with a bevel, four states ----------
def button(name, w, h, tint, press=0, rim=(.30, .315, .33), glow=0., r=9):
    d = sdf_round(w, h, r, 3); st = tile(w, h, 300, 140) * tint
    outer = d < 7
    H = np.where(outer, np.minimum(d, 4) * 1.0 - 1.4 * smooth(4, 7, d) * 3, 0)
    in_d = d - 8
    H = H + (np.clip(in_d, 0, 11) * (.72 if not press else -.55)) + per_noise(1024, 120, 4)[:h, :w] * .22
    col = np.where(outer[..., None], metal(w, h, 9, rim)[0], st * 1.12)
    l, s = light(H, .36, .20, 22)
    rgb = col * l[..., None] + s[..., None] * np.array([1, .95, .85])
    groove = np.exp(-((in_d) / 1.6) ** 2); rgb *= (1 - .75 * groove)[..., None]
    if press: rgb *= (1 - .45 * np.exp(-np.clip(in_d, 0, 99) / 9) * (in_d > 0))[..., None]
    if glow:
        rgb += (np.exp(-np.clip(in_d, 0, 99) / 12) * (in_d > 0) * glow)[..., None] * np.array([.50, .33, .11])
    yy = np.linspace(1.08, .90, h)[:, None, None]
    save(name, rgb * yy, smooth(0, 1.6, d))
button("btn", 900, 112, .80)
button("btn_hover", 900, 112, 1.12, rim=(.60, .46, .22), glow=.34)
button("btn_down", 900, 112, .62, press=1, rim=(.46, .35, .17))
button("btn_off", 900, 112, .52, rim=(.19, .20, .21))
button("btn_gold", 900, 112, 1.0, rim=(.66, .49, .21), glow=.22)
# recessed slot (portrait, minimap, bars, inputs)
d = sdf_round(96, 96, 7, 1); H = -np.minimum(d, 5) * 1.1 + per_noise(1024, 100, 3)[:96, :96] * .15
l, s = light(H, .30, .1); c = np.array([.105, .115, .125]) * l[..., None]; c *= (1 - .6 * np.exp(-np.clip(d - 5, 0, 99) / 6))[..., None]
save("slot", c, smooth(0, 1.5, d))
# parchment-dark tooltip plate
TW, TH = 800, 400
d = sdf_round(TW, TH, 8, 2); st = tile(TW, TH, 60, 500) * .55
g = np.exp(-((d - 5) / 1.3) ** 2); H = np.minimum(d, 3.5) + g + per_noise(1024, 120, 4)[:TH, :TW] * .2
l, s = light(H, .5, .15); rgb = st * l[..., None] * (1 - g[..., None]) + np.array([.55, .41, .19]) * g[..., None] * l[..., None]
save("tip", rgb, smooth(0, 1.5, d) * .97)
# outer glow for reserves and focus
d = sdf_round(128, 128, 10, 14); g = np.where(d < 0, np.exp(d / 5.0), np.exp(-d / 3.2)); save("glow", np.ones((128, 128, 3)) * np.array([1, .80, .36]), g)
y, x = np.mgrid[-64:64, -64:64] / 64.; g = np.clip(1 - np.hypot(x, y), 0, 1) ** 1.8; save("spark", np.ones((128, 128, 3)), g)
# bar fill: rounded relief, white (tinted in code)
y = np.linspace(-1, 1, 32)[:, None] * np.ones((1, 32)); v = .62 + .42 * np.sqrt(np.clip(1 - (y + .25) ** 2, 0, 1)) - .25 * np.clip(y, 0, 1); save("bar", np.repeat(v[..., None], 3, 2))

# ---------- menu slab ----------
def slab(name, w, h, rough, seed):
    p = 60; W, Hh = w + 2*p, h + 2*p; n = 2048
    e = (fbm(n, 9, 6, seed, .56)[:Hh, :W]) * rough
    d = sdf_round(W, Hh, 26, p) + e
    d = cv2.GaussianBlur(d.astype(np.float32), (0, 0), 1.2)
    big = fbm(n, 4, 7, seed + 9, .55)[:Hh, :W]; f = fbm(n, 90, 4, seed + 30, .6)[:Hh, :W]
    pits = np.clip(fbm(n, 60, 3, seed + 60)[:Hh, :W] - 1.1, 0, 2)
    crack = np.exp(-np.abs(fbm(n, 5, 6, seed + 90, .5)[:Hh, :W]) * 70) * np.clip(per_noise(n, 7, seed + 4)[:Hh, :W] - .1, 0, 1)
    edge = 34 * (1 - np.exp(-np.clip(d, 0, 400) / 26))
    chip = np.clip(1 - d / 46, 0, 1) * fbm(n, 26, 5, seed + 12, .6)[:Hh, :W] * 5
    H = edge * 1.15 + big * 2.4 + f * .75 - pits * 4 - crack * 6 + chip
    l, s = light(H, .30, .14, 14)
    vein = np.exp(-np.abs(fbm(n, 5, 5, seed + 150, .5)[:Hh, :W]) * 34)
    base = np.array([.150, .164, .172]) * (1 + .13 * big[..., None] + .04 * f[..., None]) + vein[..., None] * np.array([.060, .052, .032])
    base *= (1 - .5 * np.clip(pits, 0, 1)[..., None]) * (1 - .7 * crack[..., None])
    base = base * (1 + .75 * np.exp(-np.clip(d, 0, 400) / 16)[..., None])          # paler, freshly broken rim
    rgb = base * l[..., None] + s[..., None]
    # snow resting on the top edge
    ty = np.argmax(d > 3, axis=0); yy = np.arange(Hh)[:, None]
    thick = 7 + 9 * np.clip(fbm(n, 12, 4, seed + 77)[0, :W] * .5 + .5, 0, 1.4); below = yy - ty[None]
    m = smooth(-6, -2, below) * (1 - smooth(thick - 2.5, thick + 1, below)); m = m * (np.abs(np.arange(W) - W/2) < w/2 - 14)
    m = cv2.GaussianBlur(m.astype(np.float32), (0, 0), .9)
    sn = np.array([.80, .86, .95]) * (1.0 - .42 * np.clip(below / (thick + 1), 0, 1))[..., None]
    rgb = rgb * (1 - m[..., None]) + sn * m[..., None]
    a = np.maximum(smooth(0, 2, d), m)
    sh = cv2.GaussianBlur(np.roll(a, (14, 0), (0, 1)).astype(np.float32), (0, 0), 20) * .75
    al = a + sh * (1 - a); rgb = rgb * (a / np.maximum(al, 1e-4))[..., None]
    save(name, rgb, al)
slab("slab", 1040, 1360, 7, 5)

# ---------- engraved gold logo ----------
def text_mask(txt, size, track, S=3):
    f = ImageFont.truetype(ROOT + "/assets/fonts/display.ttf", size * S)
    w = sum(f.getlength(c) + track * S for c in txt); im = Image.new("L", (int(w + 40*S), int(size * S * 1.3))); dr = ImageDraw.Draw(im); x = 20*S
    for c in txt: dr.text((x, 0), c, font=f, fill=255); x += f.getlength(c) + track * S
    return im.resize((im.width // S, im.height // S), Image.LANCZOS)
def gold(mask, bevel=9., dark=1.):
    m = np.asarray(mask, np.float32) / 255; W = m.shape[1]
    d = edt(m > .5) ; H = np.minimum(d, bevel) * 1.15; H = cv2.GaussianBlur(H.astype(np.float32), (0, 0), .8)
    l, s = light(H, .22, .85, 20); n = fbm(1024, 40, 4, 3)[:m.shape[0] % 1025]; n = cv2.resize(fbm(1024, 40, 4, 3), (m.shape[1], m.shape[0]))
    g = np.linspace(1.12, .72, m.shape[0])[:, None, None]
    rgb = np.array([.74, .50, .18]) * g * (1 + .05 * n[..., None]) * (l[..., None] ** 1.15) + s[..., None] * np.array([1, .84, .5])
    halo = cv2.GaussianBlur(np.roll(m, (3, 2), (0, 1)), (0, 0), 3.2); halo = np.clip(halo * 2.0, 0, .92)
    rim = cv2.GaussianBlur(np.roll(m, (-3, -2), (0, 1)), (0, 0), 1.2) * .0
    rim2 = np.clip(cv2.GaussianBlur(np.roll(m, (4, 4), (0, 1)), (0, 0), 1.0), 0, 1) * .22           # lit lower lip of the engraving
    al = m + (1 - m) * np.maximum(halo, rim2); base = np.where((rim2 > halo * .99)[..., None], np.array([.45, .47, .5]), np.array([.02, .022, .026]))
    return rgb * (m / np.maximum(al, 1e-4))[..., None] + base * (1 - m / np.maximum(al, 1e-4))[..., None], al
L1 = text_mask("LORD OF", 118, 14); L2 = text_mask("ZE DIH", 216, 12)
W = 1000; H_ = 392; can = Image.new("L", (W, H_)); can.paste(L1, ((W - L1.width) // 2, -14))
can.paste(255, ((W - L2.width) // 2, 98), L2)
dr = ImageDraw.Draw(can)
for sx in (-1, 1):
    y = 66; x0 = W//2 + sx * (L1.width // 2 + 2); x1 = W//2 + sx * 440
    dr.polygon([(x0, y-4), (x1, y), (x0, y+4)], fill=255); q = 11; dr.polygon([(x0, y-q), (x0+q, y), (x0, y+q), (x0-q, y)], fill=255)
rgb, a = gold(can); save("logo", rgb, a)

# ---------- icons: SVG silhouettes turned into metal relief ----------
G = (.80, .57, .23); IR = (.60, .64, .68); PA = (.90, .82, .62); RD = (.72, .20, .13); BR = (.50, .33, .18); PU = (.50, .22, .74); GN = (.40, .55, .22); ST_ = (.56, .58, .60); DK = (.20, .20, .21); BL = (.26, .40, .62); WH = (.88, .90, .92); WHT = (.88, .68, .26)
P = lambda d: f'<path d="{d}"/>'
C = lambda x, y, r: f'<circle cx="{x}" cy="{y}" r="{r}"/>'
RC = lambda x, y, w, h, r=0: f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}"/>'
SK = lambda d, w=6: f'<path d="{d}" fill="none" stroke="#fff" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
RT = lambda s, a, x=50, y=50: f'<g transform="rotate({a} {x} {y})">{s}</g>'
def raster(svg, n):
    b = cairosvg.svg2png(bytestring=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g fill="#fff">{svg}</g></svg>'.encode(), output_width=n, output_height=n)
    return np.asarray(Image.open(io.BytesIO(b)).convert("RGBA"), np.float32)[..., 3] / 255
def icon(name, *layers, n=128):
    S = 3; N = n * S; rgb = np.zeros((N, N, 3)); al = np.zeros((N, N)); tex = cv2.resize(fbm(512, 24, 4, 77), (N, N))
    for L in layers:
        svg, c = L[0], np.array(L[1]); bev = (L[2] if len(L) > 2 else 5) * N / 200
        m = raster(svg, N); d = np.minimum(edt(m > .5), bev) / bev
        H = cv2.GaussianBlur((np.sqrt(np.clip(1 - (1 - d) ** 2, 0, 1)) * bev * .95).astype(np.float32), (0, 0), S * .7)
        l, s = light(H, .26, .55, 16); out = np.clip(cv2.GaussianBlur(m, (0, 0), S * 1.5) * 2.4, 0, 1)
        rgb = rgb * (1 - out[..., None]) + np.array([.045, .04, .035]) * out[..., None]; al = np.maximum(al, out * .96)
        g = np.linspace(1.12, .84, N)[:, None, None]
        r = c * g * l[..., None] * (1 + .06 * tex[..., None]) + s[..., None] * (c * .5 + .5) * .8
        rgb = rgb * (1 - m[..., None]) + np.clip(r, 0, 1) * m[..., None]; al = np.maximum(al, m)
    pm = np.dstack([rgb * al[..., None], al]).astype(np.float32); pm = cv2.resize(pm, (n, n), interpolation=cv2.INTER_AREA)
    a = pm[..., 3]; c = pm[..., :3] / np.maximum(a, 1e-4)[..., None]
    c = c * .76 + c.mean(-1, keepdims=True) * .24                       # keep the palette muted
    save("icons/" + name, c * np.array([1.0, .975, .93]), a)

SW = P("M50 5 L57 17 L56 64 L44 64 L43 17 Z"); HILT = P("M29 63 H71 V71 H29 Z") + RC(45.5, 70, 9, 17, 2) + C(50, 90, 6)
def mir(s): return f'<g transform="translate(100 0) scale(-1 1)">{s}</g>'
icon("amove", (RT(SW, 45), IR), (RT(HILT, 45), G), (RT(SW, -45), IR), (RT(HILT, -45), G))
SH = P("M50 8 C62 16 74 18 86 18 C87 52 78 78 50 93 C22 78 13 52 14 18 C26 18 38 16 50 8 Z")
icon("hold", (SH, G, 7), (P("M50 18 C59 24 68 26 77 27 C77 53 70 72 50 83 C30 72 23 53 23 27 C32 26 41 24 50 18 Z"), (.30, .33, .37), 5), (P("M45 30 H55 V44 H68 V54 H55 V74 H45 V54 H32 V44 H45 Z"), G, 4))
icon("stop", (P("M33 8 H67 L92 33 V67 L67 92 H33 L8 67 V33 Z"), RD, 8), (RC(27, 42, 46, 16, 3), PA, 5))
BELL = P("M50 14 C68 14 72 32 73 48 C74 62 78 68 86 76 H14 C22 68 26 62 27 48 C28 32 32 14 50 14 Z")
icon("roar", (C(50, 84, 9), (.62, .42, .16), 6), (BELL, G, 13), (SK("M27 62 H73", 4), (.55, .37, .14), 2), (C(50, 12, 7) , G, 4), (SK("M10 30 Q3 46 9 60", 5) + SK("M90 30 Q97 46 91 60", 5), PA, 3))
icon("yablaka", (P("M50 32 C60 20 90 22 88 52 C86 78 68 94 58 92 C53 90 47 90 42 92 C32 94 14 78 12 52 C10 22 40 20 50 32 Z"), (.86, .55, .14), 22), (P("M24 40 C27 32 34 29 38 30 C32 36 28 44 27 52 C22 50 22 45 24 40 Z"), (.98, .85, .5), 3), (SK("M50 34 C49 24 52 16 58 9", 6), BR, 3), (P("M56 20 C64 8 78 8 86 13 C80 24 66 27 56 20 Z"), GN, 5))
HAM = P("M18 16 H70 C80 18 84 26 86 36 H66 V40 H18 Z"); HND = RC(41, 38, 12, 54, 4)
icon("build", (RT(HND, 38), BR, 5), (RT(HAM, 38), IR, 7))
icon("upgrade", (P("M50 8 L88 46 H66 V58 H34 V46 H12 Z"), G, 8), (P("M34 64 H66 V74 H34 Z M34 80 H66 V90 H34 Z"), G, 4))
icon("demolish", (P("M12 92 L18 50 L34 58 L44 34 L58 52 L74 40 L88 92 Z"), ST_, 6), (P("M58 4 L38 30 L52 30 L42 54 L70 24 L56 24 L68 4 Z"), (.92, .56, .16), 5), (P("M30 74 L40 66 L52 78 L62 68 L72 80 L62 92 H36 Z"), (.36, .37, .39), 4))
icon("cancel", (RT(RC(42, 6, 16, 88, 4), 45) + RT(RC(42, 6, 16, 88, 4), -45), RD, 8))
FLAG = P("M24 12 C40 4 52 22 82 12 L74 32 L82 52 C54 62 42 42 24 52 Z")
icon("army", (RC(17, 6, 7, 88, 3), BR, 4), (FLAG, BL, 7), (P("M46 20 L54 20 L54 27 L61 27 L61 35 L54 35 L54 46 L46 46 L46 35 L39 35 L39 27 L46 27 Z"), G, 3), (C(20.5, 8, 6), G, 4))
icon("deploy", (P("M50 94 L14 56 H36 V8 H64 V56 H86 Z"), G, 9))
icon("menu", (RC(12, 18, 76, 14, 4) + RC(12, 43, 76, 14, 4) + RC(12, 68, 76, 14, 4), G, 6))
icon("pause", (RC(20, 14, 22, 72, 4) + RC(58, 14, 22, 72, 4), G, 7))
icon("play", (P("M22 10 L86 50 L22 90 Z"), G, 9))
icon("fast", (P("M10 16 L50 50 L10 84 Z") + P("M50 16 L92 50 L50 84 Z"), G, 7))
star = "M50 6 L62 37 L95 39 L69 60 L78 92 L50 74 L22 92 L31 60 L5 39 L38 37 Z"
icon("star", (P(star), G, 11)); icon("star_empty", (P(star), (.20, .20, .20), 6))
icon("lock", (SK("M30 48 V32 C30 8 70 8 70 32 V48", 11), IR, 5), (RC(16, 44, 68, 48, 7), G, 8), (C(50, 64, 7) + RC(46.5, 66, 7, 16, 2), DK, 2))
icon("check", (SK("M14 54 L40 80 L86 20", 16), (.50, .68, .28), 7))
icon("skull", (P("M50 8 C80 8 90 30 88 50 C87 62 78 68 74 72 V88 H26 V72 C22 68 13 62 12 50 C10 30 20 8 50 8 Z"), PA, 14), (C(33, 50, 11) + C(67, 50, 11) + P("M50 58 L57 72 H43 Z") + RC(38, 78, 4, 12) + RC(48, 78, 4, 12) + RC(58, 78, 4, 12), DK, 2))
icon("gate", (P("M8 92 V30 H14 V18 H26 V28 H37 V18 H63 V28 H74 V18 H86 V30 H92 V92 Z"), ST_, 6), (P("M28 92 V58 C28 36 72 36 72 58 V92 Z"), BR, 4), (SK("M40 46 V92 M50 42 V92 M60 46 V92 M29 62 H71 M29 78 H71", 3), DK, 1))
icon("hall", (RC(10, 48, 80, 44, 1), ST_, 6), (P("M4 50 L50 14 L96 50 Z"), RD, 7), (P("M42 92 V72 C42 60 58 60 58 72 V92 Z") + RC(20, 62, 12, 14, 1) + RC(68, 62, 12, 14, 1), DK, 2), (RC(48, 2, 3, 18), BR, 2), (P("M51 3 L70 8 L51 14 Z"), G, 3))
icon("camp", (P("M50 14 L94 88 H6 Z"), (.74, .68, .54), 8), (P("M50 40 L66 88 H34 Z"), DK, 3), (SK("M50 16 L42 4 M50 16 L58 4", 5), BR, 2))
HOUSE = lambda roof, wall: ((RC(18, 46, 64, 46, 1), wall, 6), (P("M50 8 L96 50 L88 58 L50 26 L12 58 L4 50 Z"), roof, 5), (P("M50 26 L82 53 V56 H18 V53 Z"), wall, 3), (RC(42, 64, 16, 28, 1), DK, 2))
icon("b_house", *HOUSE((.62, .30, .16), PA))
icon("b_goldmine", (P("M4 92 L24 34 L42 46 L56 16 L78 44 L96 92 Z"), ST_, 7), (P("M32 92 V66 C32 50 68 50 68 66 V92 Z"), DK, 3), (SK("M30 92 V62 M70 92 V62 M26 60 H74", 7), BR, 3), (C(44, 86, 7) + C(56, 86, 7) + C(50, 77, 7), G, 5))
icon("b_farm", (SK("M50 94 V30", 5) + SK("M30 94 C32 70 28 52 22 38", 5) + SK("M70 94 C68 70 72 52 78 38", 5), (.62, .46, .18), 2), ("".join(f'<ellipse cx="{x}" cy="{y}" rx="6" ry="10" transform="rotate({a} {x} {y})"/>' for x, y, a in ((50, 10, 0), (41, 22, -28), (59, 22, 28), (41, 38, -28), (59, 38, 28), (41, 54, -28), (59, 54, 28), (19, 24, -15), (12, 38, -45), (29, 36, 15), (17, 53, -45), (33, 51, 15), (81, 24, 15), (88, 38, 45), (71, 36, -15), (83, 53, 45), (67, 51, -15))), WHT, 5))
icon("b_lumberyard", (RC(10, 60, 80, 24, 12), BR, 9), (RC(20, 36, 62, 24, 12), (.58, .39, .21), 9), (C(80, 72, 11) + C(72, 48, 11), PA, 4), (C(80, 72, 5) + C(72, 48, 5), BR, 2), (RT(RC(46, 0, 7, 60, 3), 40), (.60, .42, .22), 3), (RT(P("M50 2 C66 2 74 14 72 26 L50 24 Z"), 40), IR, 5))
icon("b_quarry", (P("M6 90 L10 60 L34 54 L48 66 L48 90 Z") , ST_, 6), (P("M50 90 L50 62 L70 52 L94 64 L94 90 Z"), (.48, .50, .53), 6), (P("M24 52 L32 28 L58 24 L72 48 L50 60 Z"), (.66, .68, .70), 7))
icon("b_barracks", *HOUSE((.24, .36, .56), ST_), (RT(SW, 45), IR), (RT(SW, -45), IR), (RT(HILT, 45) + RT(HILT, -45), G))
icon("b_archery", (C(50, 50, 44), PA, 6), (C(50, 50, 33), RD, 4), (C(50, 50, 22), PA, 4), (C(50, 50, 11), RD, 4), (SK("M50 50 L90 10", 5), BR, 2), (P("M84 4 L96 4 L96 16 L86 22 L78 14 Z"), WH, 3))
icon("b_tower", (P("M26 92 L30 40 H70 L74 92 Z"), ST_, 8), (P("M20 42 V12 H33 V22 H43 V12 H57 V22 H67 V12 H80 V42 Z"), ST_, 6), (P("M44 92 V76 C44 68 56 68 56 76 V92 Z") + RC(47, 50, 6, 14, 1), DK, 2))
icon("catapult", (SK("M10 74 H90", 9), BR, 4), (SK("M30 74 L52 38 L70 74", 8), BR, 4), (SK("M62 72 L24 20", 8), (.60, .42, .22), 4), (C(22, 17, 13), ST_, 10), (C(24, 80, 13) + C(76, 80, 13), (.42, .29, .16), 5), (C(24, 80, 5) + C(76, 80, 5), IR, 3))
icon("b_smithy", (P("M4 34 H74 V28 H96 C94 48 78 52 66 54 V68 L80 84 V92 H22 V84 L36 68 V56 C18 54 6 46 4 34 Z"), IR, 8), (P("M40 6 L46 18 L58 10 L56 24 L46 28 L32 22 Z"), (.95, .60, .18), 4))
import shutil
for a, b in (("catapult", "b_siegeyard"), ("hall", "b_humanhall"), ("camp", "b_camp"), ("hall", "b_orchall"), ("gate", "b_gate"), ("b_tower", "b_orc_tower"), ("b_house", "b_orc_hut"), ("b_farm", "b_orc_farmhouse")): shutil.copy(f"{ICO}/{a}.png", f"{ICO}/{b}.png")
icon("b_orc_market", (P("M8 40 L18 12 H82 L92 40 Z"), RD, 5), (P("M24 12 H36 L32 40 H18 Z M50 12 H62 L66 40 H50 Z"), PA, 4), (RC(14, 40, 6, 52) + RC(80, 40, 6, 52), BR, 3), (RC(10, 66, 80, 26, 2), (.44, .30, .17), 5), (C(34, 62, 8) + C(50, 60, 9) + C(66, 62, 8), G, 6))
HELM = P("M50 6 C78 6 86 28 86 48 V84 L62 94 V62 H38 V94 L14 84 V48 C14 28 22 6 50 6 Z")
icon("helm", (HELM, IR, 12), (P("M20 44 H80 V56 H56 V80 H44 V56 H20 Z"), DK, 2), (RC(46.5, 6, 7, 36, 3), G, 4))
icon("bow", (SK("M30 6 C86 22 86 78 30 94", 9), BR, 5), (SK("M30 6 V94", 3), PA, 1), (SK("M10 50 H84", 5), (.70, .52, .3), 2), (P("M80 38 L98 50 L80 62 Z"), IR, 4), (P("M4 40 L18 40 L24 50 L18 60 L4 60 L10 50 Z"), RD, 3))
icon("sword", (RT(SW, 40), IR), (RT(HILT, 40), G))
icon("knight", (P("M24 94 C26 74 40 66 38 54 C30 60 22 62 14 56 C12 44 24 34 32 24 L34 8 L46 16 C74 18 88 44 84 94 Z"), IR, 12), (C(40, 34, 4), DK, 2), (P("M46 16 C74 18 90 44 86 94 L74 94 C76 58 66 34 44 26 Z"), RD, 5))
icon("cross", (P("M37 8 H63 V37 H92 V63 H63 V92 H37 V63 H8 V37 H37 Z"), (.42, .60, .28), 9))
icon("axe", (RT(RC(45, 4, 10, 92, 4), 30), BR, 5), (RT(P("M55 10 C76 2 92 14 94 32 C92 48 78 58 55 48 Z") + P("M45 14 L22 24 V38 L45 46 Z"), 30), IR, 7))
icon("mail", (P("M30 10 L40 20 H60 L70 10 L94 24 L86 48 L76 44 V92 H24 V44 L14 48 L6 24 Z"), IR, 8), (P("M24 78 H76 V86 H24 Z M40 20 H60 L50 36 Z"), G, 3))
icon("hide", (P("M50 6 C58 14 70 10 82 6 L78 28 L94 40 L80 52 L84 78 L68 74 L62 94 L50 82 L38 94 L32 74 L16 78 L20 52 L6 40 L22 28 L18 6 C30 10 42 14 50 6 Z"), (.42, .50, .24), 12), (C(38, 34, 5) + C(62, 34, 5), DK, 2), (SK("M36 60 L64 60 M42 54 V66 M50 54 V66 M58 54 V66", 3), PA, 1))
icon("horn", (P("M8 22 C30 20 60 26 74 44 C84 58 84 74 78 90 C70 78 58 66 42 58 C26 52 12 50 8 44 Z"), (.84, .74, .52), 10), (P("M4 18 H16 V48 H4 Z"), G, 4), (P("M66 84 C70 74 82 72 92 80 L84 96 C78 92 72 88 66 84 Z"), G, 4), (SK("M34 25 C38 35 38 46 34 54 M56 32 C58 44 56 54 50 62", 5), G, 2))
icon("heart", (P("M50 90 C10 62 4 40 12 24 C22 8 42 10 50 26 C58 10 78 8 88 24 C96 40 90 62 50 90 Z"), RD, 16))
icon("crown", (P("M8 26 L30 48 L50 12 L70 48 L92 26 L84 78 H16 Z"), G, 8), (RC(16, 78, 68, 12, 3), G, 4), (C(50, 60, 7), RD, 6), (C(30, 64, 5) + C(70, 64, 5), PU, 4))
icon("hourglass", (RC(18, 6, 64, 11, 4) + RC(18, 83, 64, 11, 4), G, 4), (P("M26 17 H74 C74 36 58 42 56 50 C58 58 74 64 74 83 H26 C26 64 42 58 44 50 C42 42 26 36 26 17 Z"), (.62, .70, .74), 5), (P("M34 30 H66 C62 38 52 42 50 50 C54 66 62 70 66 81 H34 C38 70 48 66 50 50 C48 42 38 38 34 30 Z"), WHT, 4))
COIN = lambda x, y: f'<ellipse cx="{x}" cy="{y}" rx="25" ry="11"/>'
CS = lambda x, ys: [q for y in ys for q in ((f'<path d="M{x-25} {y} V{y+8} A25 11 0 0 0 {x+25} {y+8} V{y} Z"/>', (.62, .42, .13), 2), (COIN(x, y), (.93, .69, .25), 5))]
icon("res_gold", *CS(68, (74, 62, 50)), *CS(32, (80, 68, 56, 44, 32)))
icon("taxes", *CS(50, (78, 66, 54, 42)), (P("M50 2 L68 22 H57 V34 H43 V22 H32 Z"), (.50, .68, .28), 4))
icon("cheap", *CS(50, (80, 68, 56)), (P("M50 44 L68 24 H57 V6 H43 V24 H32 Z"), RD, 4))
icon("res_gems", (P("M26 14 H74 L94 40 L50 94 L6 40 Z"), (.42, .17, .66), 4), (P("M26 14 L6 40 H30 Z"), (.62, .34, .86), 3), (P("M30 40 L50 14 L70 40 Z"), (.78, .54, .98), 3), (P("M30 40 H70 L50 92 Z"), (.56, .27, .82), 4), (P("M74 14 L94 40 H70 Z"), (.50, .22, .74), 3))
icon("res_food", (P("M10 60 C6 36 30 22 54 24 C80 24 96 40 92 60 C88 78 70 82 50 82 C28 82 12 78 10 60 Z"), (.76, .50, .22), 17), (SK("M32 36 L42 52 M50 32 L58 48 M68 34 L74 50", 6), (.94, .78, .48), 3))
icon("res_wood", (RC(6, 54, 78, 28, 14), (.46, .30, .16), 11), (RC(18, 24, 78, 28, 14), (.54, .36, .19), 11), (C(20, 68, 14) + C(82, 38, 14), (.84, .68, .42), 4), (C(20, 68, 8) + C(82, 38, 8), (.66, .47, .25), 3), (C(20, 68, 3) + C(82, 38, 3), (.86, .70, .45), 1))
icon("res_stone", (P("M6 58 L30 48 L54 58 L54 82 L30 92 L6 82 Z"), (.44, .47, .50), 5), (P("M48 58 L72 48 L96 58 L96 82 L72 92 L48 82 Z"), (.50, .53, .56), 5), (P("M26 24 L50 14 L74 24 L74 46 L50 56 L26 46 Z"), (.58, .61, .64), 5), (P("M26 24 L50 14 L74 24 L50 34 Z M6 58 L30 48 L48 56 L30 66 Z"), (.76, .79, .82), 3))
icon("res_pop", (P("M14 94 C14 66 30 58 50 58 C70 58 86 66 86 94 Z"), BL, 10), (C(50, 34, 24), (.86, .66, .48), 16), (P("M24 34 C22 4 78 4 76 34 C66 26 34 26 24 34 Z"), IR, 6))
icon("gear", (P("M43 4 H57 L60 17 L70 21 L81 13 L91 24 L83 35 L87 44 L98 47 V58 L85 61 L81 71 L89 82 L79 92 L68 84 L58 88 L56 98 H43 L40 87 L30 83 L19 91 L9 80 L17 69 L13 59 L2 56 V44 L14 41 L18 31 L10 20 L21 10 L32 18 L41 15 Z"), IR, 7), (C(50, 50, 17), DK, 3))

# slider knob and check box, drawn as small gold studs
icon("knob", (P("M50 4 L96 50 L50 96 L4 50 Z"), G, 16), (C(50, 50, 13), RD, 8), n=64)
