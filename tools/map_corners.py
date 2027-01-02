"""The four corners of the minimap: the country around the land, seen like on the field, so that the turned map fills its square frame. Run: map_corners.py (from the project folder).
Writes assets/ui/corners_<town>.webp; the middle, where the land lies, is clear."""
import random
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance, ImageChops
N, B = 512, 'assets/hd/'
pic = lambda p: Image.open(B + p + '.pic').convert('RGBA')
TOWN = {'rizhon': ('snow', (.80, .88, 1.0), ['peak_a', 'peak_b', 'peak_c'], 110, 56), 'amsterdam': (None, (22, 62, 84), ['isle_a', 'isle_b', 'isle_c'], 62, 62), 'bomboklat': ('rock', (.50, .42, .40), ['ash_a', 'ash_b', 'ash_c'], 96, 56)}
S = 2; W = N * S
SIDES = {'bomboklat': (3200, 4600)}      # the land there is longer than wide
for town, (ground, col, names, size, step) in TOWN.items():
    random.seed(5)
    if ground:
        t = pic('terrain/' + ground).convert('RGB').resize((300, 300), Image.LANCZOS); o = Image.new('RGB', (W, W)); [o.paste(t, (x, y)) for x in range(0, W, 300) for y in range(0, W, 300)]; o = Image.merge('RGB', [c.point(lambda v, k=k: int(v * k)) for c, k in zip(o.split(), col)])
    else:
        o = Image.new('RGB', (W, W), col); d = ImageDraw.Draw(o)
        for _ in range(900): x, y, l = random.randrange(W), random.randrange(W), random.randrange(6, 26); d.arc((x, y, x + l, y + l * .5), 200, 340, fill=tuple(int(c * 1.5 + 12) for c in col), width=2)
    spr = [pic('buildings/' + n) for n in names]; spr = [s.crop(s.getbbox()) for s in spr]; mx, my = SIDES.get(town, (1, 1)); q = W / (mx + my) / 2 ** .5; hx, hy = mx * q, my * q; land = lambda x, y: abs(x - W / 2 + y - W / 2) / 2 ** .5 < hx and abs(y - W / 2 - x + W / 2) / 2 ** .5 < hy; turn = lambda a, b, r=.985: (W / 2 + (a * hx - b * hy) * r / 2 ** .5, W / 2 + (a * hx + b * hy) * r / 2 ** .5)
    y = -10
    while y < W + size * 2:
        x = -30 + random.randrange(step)
        while x < W + 40:
            s = random.choice(spr); k = size * S * random.uniform(.7, 1.15) / max(s.size); s = s.resize((max(1, int(s.width * k)), max(1, int(s.height * k))), Image.LANCZOS)
            if random.random() < .5: s = s.transpose(Image.FLIP_LEFT_RIGHT)
            px, py = int(x - s.width / 2), int(y - s.height)
            # the whole peak stays off the land behind it, its foot off the land before it
            if not any(land(px + s.width * a, py + s.height * b) for a, b in ((.5, .12), (.2, .6), (.8, .6), (.12, .95), (.88, .95))): o.paste(s, (px, py), s)
            x += step * S * random.uniform(.7, 1.3)
        y += step * S * .55
    m = Image.new('L', (W, W), 255); ImageDraw.Draw(m).polygon([turn(-1, -1), turn(1, -1), turn(1, 1), turn(-1, 1)], fill=0)
    sh = m.filter(ImageFilter.GaussianBlur(14)); o = Image.composite(o, ImageEnhance.Brightness(o).enhance(.45), sh.point(lambda v: min(255, max(0, int((v - 120) * 2.0)))))       # a cliff's shade along the land
    o = ImageEnhance.Brightness(o).enhance({'rizhon': .74, 'amsterdam': .95}.get(town, 1.25)); o.putalpha(m); o.resize((N, N), Image.LANCZOS).save('assets/ui/corners_%s.webp' % town, quality=86)
